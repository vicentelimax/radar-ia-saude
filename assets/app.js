/* Radar Regulatório de IA em Saúde — cálculos, gráficos e interações. */
(function () {
  const VA = window.VA = {tema: '', sel: null, selMat: null, comp: 'ANVISA / Brasil'};
  VA.MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  VA.NIV = ['Nada', 'Sinalizado', 'Rascunho', 'Vigente'];
  VA.FORCAS = ['Lei ou norma vinculante', 'Guidance final', 'Rascunho ou consulta', 'Sinal ou relatório'];
  VA.FCHAVE = ['lei', 'final', 'rascunho', 'sinal'];
  VA.FROT = ['Lei ou norma', 'Guidance final', 'Rascunho ou consulta', 'Sinal ou relatório'];
  VA.RAIO = [8, 6.5, 5, 4];
  VA.raio = (e) => VA.RAIO[Math.max(0, VA.FORCAS.indexOf(e.forca))] || 5;
  VA.dt = (s) => { const [y, m, d] = String(s).split('-'); return {y, mon: VA.MESES[+m - 1], d: +d}; };
  VA.fmt = (e) => {
    if (!e.data) return 'sem data';
    const f = VA.dt(e.data);
    if (e.precisao === 'dia') return `${f.d} ${f.mon} ${f.y}`;
    if (e.precisao === 'mês') return `${f.mon} ${f.y}`;
    if (e.precisao === 'periodo' && e.inicio) {
      const i = VA.dt(e.inicio);
      return i.y === f.y ? `${i.mon}–${f.mon} ${f.y}` : `${i.mon} ${i.y}–${f.mon} ${f.y}`;
    }
    return `até o fim de ${f.y}`;
  };
  VA.fmtData = (s) => { const f = VA.dt(s); return `${f.d} ${f.mon} ${f.y}`; };
  VA.ordData = (e) => (e.data ? e.data + (e.precisao === 'dia' ? '0' : '1') : '9999');
  VA.temas = (rows) => Array.from(new Set(rows.map((r) => r.tema))).sort((a, b) => a.localeCompare(b, 'pt'));
  VA.cor = (tema, rows) => dash.colors[VA.temas(rows).indexOf(tema) % dash.colors.length];
  VA.safeUrl = (u) => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('http://')) ? u : null);
  VA.el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  VA.link = (u, text) => { const a = VA.el('a', 'va-link', text); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  VA.ordem = (ag) => ag.slice().sort((a, b) => a.ordem - b.ordem).map((r) => r.agencia);
  VA.motion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  VA.redraw = () => ['legenda', 'timeline', 'detalhe', 'matriz', 'detalhe-mat', 'f-comp', 'proximos', 'tema-ativo'].forEach((n) => dash.draw(n));
  VA.refocus = (key) => {
    if (!key) return;
    setTimeout(() => requestAnimationFrame(() => {
      const n = Array.from(document.querySelectorAll('[data-fkey]')).find((x) => x.getAttribute('data-fkey') === key);
      if (n) n.focus({preventScroll: true});
    }), 0);
  };
  VA.act = (key, fn) => { fn(); VA.redraw(); VA.refocus(key); };
  VA.tip = (tip, nodes, cx, cy, W) => {
    tip.replaceChildren(...nodes);
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(0, Math.min(W - tw, cx - tw / 2)) + 'px';
    let tp = cy - th - 12; if (tp < 0) tp = cy + 14;
    tip.style.top = tp + 'px';
  };
  VA.irParaMarco = (id) => {
    VA.sel = id; VA.tema = ''; VA.redraw();
    const t = document.getElementById('linha-do-tempo');
    if (t) t.scrollIntoView({behavior: VA.motion() ? 'smooth' : 'auto', block: 'start'});
    VA.refocus('ev:' + id);
  };
  VA.estado = (el, c, msg) => {
    if (c.status === 'loading') { el.textContent = '—'; return false; }
    el.classList.remove('dash-skeleton');
    if (c.status !== 'ok') { el.textContent = c.status === 'error' ? (msg || 'Não foi possível carregar.') : '—'; return false; }
    return true;
  };

  const ST = window.ST = {step: 0, op: new Map()};
  ST.STEPS = [
    {ag: null, f: (e) => e.status === 'Publicado' && String(e.data || '').startsWith('2026')},
    {ag: ['FDA']},
    {ag: ['EMA / UE']},
    {ag: ['MHRA', 'NICE']},
    {ag: ['Health Canada', 'TGA']},
    {ag: ['PMDA / MHLW', 'NMPA']},
    {ag: ['ANVISA / Brasil']},
    {ag: ['OMS / IMDRF']},
    {ag: null, f: (e) => e.status !== 'Publicado'}
  ];

  /* ---------- Linha do tempo (usada na análise, na história e na impressão) ---------- */
  VA.timeline = (el, wrap, tip, opt) => {
    const ev = dash.data('eventos'), ag = dash.data('agencias');
    if (ev.status === 'error' || ag.status === 'error') { el.classList.remove('dash-skeleton'); wrap.textContent = 'Não foi possível carregar a linha do tempo.'; return null; }
    if (ev.status !== 'ok' || ag.status !== 'ok') { wrap.textContent = '—'; return null; }
    el.classList.remove('dash-skeleton');
    if (tip) tip.hidden = true;
    const lanes = VA.ordem(ag.data);
    const parse = d3.utcParse('%Y-%m-%d');
    const evs = ev.data.filter((e) => e.data && lanes.includes(e.agencia))
      .map((e) => Object.assign({}, e, {dt: parse(e.data), di: e.precisao !== 'dia' && e.inicio ? parse(e.inicio) : null}));
    const W = Math.max(280, el.clientWidth || 640);
    const compact = opt.story && W < 600;
    const laneH = compact ? 21 : opt.story ? 30 : 34, top = 24, bottom = 12, H = top + lanes.length * laneH + bottom;
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', opt.label);
    wrap.replaceChildren(svg.node());
    const bands = svg.append('g');
    const labels = svg.append('g').selectAll('text').data(lanes).join('text')
      .attr('class', (a) => (opt.laneOn && !opt.laneOn(a) ? 'st-lab' : opt.story ? 'st-lab-on' : 'va-strong')).text((a) => a);
    if (compact) labels.style('font-size', '10px');
    let maxw = 0;
    labels.each(function () { maxw = Math.max(maxw, this.getComputedTextLength()); });
    const ml = Math.ceil(maxw) + 14, mr = 14;
    const x = d3.scaleUtc().domain([new Date(Date.UTC(2024, 0, 1)), new Date(Date.UTC(2029, 0, 1))]).range([ml, W - mr]);
    const y = (a) => top + lanes.indexOf(a) * laneH + laneH / 2;
    bands.selectAll('rect').data(lanes).join('rect').attr('x', 0).attr('width', W).attr('y', (d, i) => top + i * laneH).attr('height', laneH)
      .attr('class', (d, i) => (i % 2 ? 'va-band' : 'va-band-alt'));
    labels.attr('x', ml - 8).attr('y', (a) => y(a)).attr('dy', '0.35em').attr('text-anchor', 'end');
    const anos = x.ticks(d3.utcYear.every(1));
    svg.append('g').selectAll('line').data(anos).join('line').attr('class', 'va-grid')
      .attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', top).attr('y2', H - bottom);
    const meio = anos.slice(0, -1).map((d) => new Date(Date.UTC(d.getUTCFullYear(), 6, 1)));
    svg.append('g').selectAll('text').data(meio).join('text').attr('x', (d) => x(d)).attr('y', top - 9).attr('text-anchor', 'middle').text((d) => d.getUTCFullYear());
    const xh = x(new Date());
    svg.append('line').attr('class', 'va-ref').attr('x1', xh).attr('x2', xh).attr('y1', top - 2).attr('y2', H - bottom);
    svg.append('text').attr('x', xh + 4).attr('y', H - 2).text('hoje');
    const sc = compact ? 0.7 : 1;
    const pos = new Map();
    d3.groups(evs, (e) => e.agencia).forEach(([a, list]) => {
      list.sort((p, q) => (p.di || p.dt) - (q.di || q.dt));
      let lastX = -1e9, k = 0;
      list.forEach((e) => {
        const r = VA.raio(e) * sc;
        const x0 = e.di ? x(e.di) : x(e.dt) - r;
        const x1 = e.di ? Math.max(x(e.dt) + 1, x0 + 2 * r) : x(e.dt) + r;
        k = x0 - lastX < 4 ? k + 1 : 0;
        lastX = x1;
        const off = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.min(laneH / 2 - r, 6 * Math.ceil(k / 2));
        pos.set(e.id, {x0, x1, cx: (x0 + x1) / 2, cy: y(a) + off, r});
      });
    });
    const cor = (t) => VA.cor(t, ev.data);
    const isSel = (d) => opt.sel && d.id === opt.sel;
    const marks = svg.append('g').selectAll('rect').data(evs, (d) => d.id).join('rect').attr('class', 'va-mark')
      .attr('x', (d) => pos.get(d.id).x0).attr('width', (d) => pos.get(d.id).x1 - pos.get(d.id).x0)
      .attr('y', (d) => pos.get(d.id).cy - pos.get(d.id).r).attr('height', (d) => 2 * pos.get(d.id).r)
      .attr('rx', (d) => pos.get(d.id).r)
      .style('fill', (d) => (d.status === 'Publicado' ? cor(d.tema) : 'var(--color-bg)'))
      .style('stroke', (d) => (isSel(d) ? 'var(--color-fg)' : cor(d.tema)))
      .style('stroke-width', (d) => (isSel(d) ? 3 : d.status === 'Publicado' ? 1 : 2))
      .style('stroke-dasharray', (d) => (d.status === 'A confirmar' ? '2 2' : null));
    if (opt.from && VA.motion()) {
      marks.style('opacity', (d) => (opt.from.has(d.id) ? opt.from.get(d.id) : opt.op(d)))
        .transition().duration(600).ease(d3.easeCubicOut).style('opacity', opt.op);
    } else {
      marks.style('opacity', opt.op);
    }
    if (tip) {
      marks.on('mouseenter focus', (evt, d) => {
        const p = pos.get(d.id);
        VA.tip(tip, [VA.el('strong', null, d.titulo), VA.el('div', 'va-tip-meta', `${d.agencia} · ${VA.fmt(d)} · ${d.status}`), VA.el('div', 'va-tip-meta', `${d.forca} · ${d.tema}`)], p.cx, p.cy - p.r + 6, W);
      }).on('mouseleave blur', () => { tip.hidden = true; });
    }
    if (opt.pick) {
      marks.attr('tabindex', 0).attr('role', 'button').attr('data-fkey', (d) => 'ev:' + d.id).attr('aria-pressed', (d) => String(!!isSel(d)))
        .attr('aria-label', (d) => `${d.titulo}, ${d.agencia}, ${VA.fmt(d)}, ${d.status}, ${d.forca}`)
        .on('click', (evt, d) => opt.pick(d))
        .on('keydown', (evt, d) => { if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); opt.pick(d); } });
    }
    return new Map(evs.map((d) => [d.id, opt.op(d)]));
  };
  ST.opts = (i, from) => {
    const s = ST.STEPS[i] || ST.STEPS[0];
    const hl = (e) => (!s.ag || s.ag.includes(e.agencia)) && (!s.f || s.f(e));
    return {story: true, from, laneOn: (a) => !s.ag || s.ag.includes(a), op: (d) => (hl(d) ? 1 : 0.12),
      label: `Linha do tempo de marcos regulatórios de IA em saúde, 2024 a 2028, com destaque para ${s.ag ? s.ag.join(', ') : 'todas as agências'}`};
  };

  /* ---------- Valores derivados ---------- */
  dash.calc('kpi_publicados_2026', {inputs: ['eventos'], fn: (eventos) => eventos.filter((e) => e.status === 'Publicado' && String(e.data || '').startsWith('2026')).length});
  dash.calc('kpi_previstos', {inputs: ['eventos'], fn: (eventos) => eventos.filter((e) => e.status !== 'Publicado').length});
  dash.calc('total_marcos', {inputs: ['eventos'], fn: (eventos) => eventos.length});
  dash.calc('por_forca', {inputs: ['eventos'], fn: (eventos) => VA.FORCAS.map((forca) => ({forca, n: eventos.filter((e) => e.forca === forca).length}))});
  dash.calc('forca_por_agencia', {inputs: ['eventos', 'agencias'], fn: (eventos, agencias) => agencias.slice().sort((a, b) => a.ordem - b.ordem).map((a) => {
    const es = eventos.filter((e) => e.agencia === a.agencia);
    const c = (f) => es.filter((e) => e.forca === f).length;
    return {agencia: a.agencia, lei: c(VA.FORCAS[0]), final: c(VA.FORCAS[1]), rascunho: c(VA.FORCAS[2]), sinal: c(VA.FORCAS[3]), total: es.length};
  })});
  dash.calc('maturidade_por_frente', {inputs: ['maturidade'], fn: (maturidade) => Array.from(new Set(maturidade.map((r) => r.dimensao))).map((dimensao) => {
    const rs = maturidade.filter((r) => r.dimensao === dimensao && r.nivel != null);
    return {dimensao, avaliadas: rs.length, avancadas: rs.filter((r) => Number(r.nivel) >= 2).length,
      nao_pesquisadas: maturidade.filter((r) => r.dimensao === dimensao && r.situacao === 'Não pesquisado').length};
  })});
  dash.calc('por_agencia', {inputs: ['eventos'], fn: (eventos) => {
    const m = new Map();
    eventos.forEach((e) => { const v = m.get(e.agencia) || {publicados: 0, previstos: 0}; if (e.status === 'Publicado') v.publicados++; else v.previstos++; m.set(e.agencia, v); });
    return Array.from(m, ([agencia, v]) => ({agencia, publicados: v.publicados, previstos: v.previstos}));
  }});

  /* ---------- Números no texto ---------- */
  ['kpi_publicados_2026', 'kpi_previstos', 'total_marcos'].forEach((id) => dash.draw(id, (el) => {
    const c = dash.data(id);
    if (!VA.estado(el, c, '—')) return;
    el.textContent = String(c.data);
  }));
  dash.draw('verificado', (el) => {
    const c = dash.data('meta');
    if (c.status !== 'ok' || !c.data.verificado) { el.textContent = '—'; return; }
    el.textContent = VA.fmtData(c.data.verificado);
  });
  dash.draw('n-forca', (el) => {
    const c = dash.data('por_forca');
    if (!VA.estado(el, c, '—')) return;
    const r = c.data.find((x) => x.forca === el.getAttribute('data-forca'));
    el.textContent = r ? String(r.n) : '—';
  });
  dash.draw('proximo-prazo', (el) => {
    const c = dash.data('prazos');
    if (!VA.estado(el, c, '—')) return;
    const hoje = new Date().toISOString().slice(0, 10);
    const p = c.data.filter((r) => r.data > hoje).sort((a, b) => (a.data < b.data ? -1 : 1))[0];
    el.textContent = p ? `${VA.fmtData(p.data)} (${p.agencia})` : '—';
  });
  dash.draw('cnt', (el) => {
    const c = dash.data('por_agencia');
    if (!VA.estado(el, c, '—')) return;
    const r = c.data.find((x) => x.agencia === el.getAttribute('data-ag'));
    el.textContent = r ? String(r.publicados) : '—';
  });

  /* ---------- História ---------- */
  dash.draw('story-chart', {
    mount(el) { const w = VA.el('div'); const t = VA.el('div', 'va-tip'); t.hidden = true; el.replaceChildren(w, t); return {w, t}; },
    update(el, m) { const res = VA.timeline(el, m.w, m.t, ST.opts(ST.step, ST.op.size ? ST.op : null)); if (res) ST.op = res; }
  });
  dash.draw('print-chart', (el) => {
    const w = VA.el('div');
    el.replaceChildren(w);
    VA.timeline(el, w, null, ST.opts(Number(el.getAttribute('data-step')) || 0, null));
  });
  dash.draw('st-legenda', (el) => {
    const ev = dash.data('eventos');
    if (ev.status !== 'ok') { el.replaceChildren(); return; }
    el.replaceChildren(...VA.temas(ev.data).map((t) => {
      const s = VA.el('span'); const sw = VA.el('i', 'va-sw'); sw.style.background = VA.cor(t, ev.data);
      s.append(sw, document.createTextNode(t)); return s;
    }));
  });

  /* ---------- Prazos ---------- */
  dash.draw('prazos', (el) => {
    const c = dash.data('prazos');
    if (c.status === 'loading') return;
    if (c.status !== 'ok') { el.replaceChildren(VA.el('li', 'va-hint', 'Não foi possível carregar os prazos.')); return; }
    const hoje = new Date();
    const h0 = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate());
    el.replaceChildren(...c.data.slice().sort((a, b) => (a.data < b.data ? -1 : 1)).map((p) => {
      const li = VA.el('li', 'va-prazo');
      const [y, m, d] = p.data.split('-').map(Number);
      const dias = Math.round((Date.UTC(y, m - 1, d) - h0) / 86400000);
      const col = VA.el('div', 'va-prazo-data', VA.fmtData(p.data));
      col.append(VA.el('span', 'va-prazo-dias' + (dias <= 0 ? ' va-vigente' : ''), dias <= 0 ? 'em vigor' : `faltam ${dias.toLocaleString('pt-BR')} dias`));
      const body = VA.el('div');
      const quem = VA.el('p'); quem.append(VA.el('b', null, p.quem), document.createTextNode(` · ${p.agencia}`));
      body.append(quem, VA.el('p', null, p.oque));
      const u = VA.safeUrl(p.fonte);
      if (u) body.append(VA.link(u, 'Fonte oficial ↗'));
      li.append(col, body);
      return li;
    }));
  });

  /* ---------- Marcos por agência e força ---------- */
  dash.draw('forca-legenda', (el) => {
    el.replaceChildren(...VA.FROT.map((t, i) => {
      const s = VA.el('span'); const sw = VA.el('i', 'va-sq'); sw.style.background = dash.colors[i];
      s.append(sw, document.createTextNode(t)); return s;
    }));
  });
  dash.draw('forca-agencia', {
    mount(el) { const w = VA.el('div'); const t = VA.el('div', 'va-tip'); t.hidden = true; el.replaceChildren(w, t); return {w, t}; },
    update(el, m) {
      const c = dash.data('forca_por_agencia');
      if (c.status === 'error') { el.classList.remove('dash-skeleton'); m.w.textContent = 'Não foi possível carregar o gráfico.'; return; }
      if (c.status !== 'ok') { m.w.textContent = '—'; return; }
      el.classList.remove('dash-skeleton');
      m.t.hidden = true;
      const rows = c.data;
      const W = Math.max(260, el.clientWidth);
      const svg = d3.create('svg');
      m.w.replaceChildren(svg.node());
      const meas = svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'va-strong').text((r) => r.agencia);
      let maxw = 0; meas.each(function () { maxw = Math.max(maxw, this.getComputedTextLength()); });
      meas.remove();
      const narrow = W - maxw < 220;
      const rowH = narrow ? 40 : 30, top = 4, H = top + rows.length * rowH;
      svg.attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
        .attr('aria-label', 'Barras empilhadas: marcos por agência divididos em lei, guidance final, rascunho e sinal');
      const ml = narrow ? 0 : Math.ceil(maxw) + 12, mr = 32;
      const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.total) || 1]).range([ml, W - mr]);
      const bh = 16;
      const yb = (i) => top + i * rowH + (narrow ? 20 : (rowH - bh) / 2);
      svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'va-strong')
        .attr('x', narrow ? 0 : ml - 8).attr('y', (r, i) => (narrow ? top + i * rowH + 12 : yb(i) + bh / 2)).attr('dy', '0.35em')
        .attr('text-anchor', narrow ? 'start' : 'end').text((r) => r.agencia);
      const segs = [];
      rows.forEach((r, i) => { let acc = 0; VA.FCHAVE.forEach((k, j) => { if (r[k] > 0) segs.push({r, i, j, v: r[k], x0: acc}); acc += r[k]; }); });
      const rects = svg.append('g').selectAll('rect').data(segs).join('rect')
        .attr('x', (s) => x(s.x0)).attr('width', (s) => Math.max(0, x(s.x0 + s.v) - x(s.x0) - 1)).attr('y', (s) => yb(s.i)).attr('height', bh)
        .style('fill', (s) => dash.colors[s.j]);
      svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'va-strong')
        .attr('x', (r) => x(r.total) + 6).attr('y', (r, i) => yb(i) + bh / 2).attr('dy', '0.35em').text((r) => r.total);
      rects.on('mouseenter', (evt, s) => VA.tip(m.t, [VA.el('strong', null, s.r.agencia), VA.el('div', 'va-tip-meta', `${VA.FROT[s.j]}: ${s.v} de ${s.r.total}`)], x(s.x0 + s.v / 2), yb(s.i), W))
        .on('mouseleave', () => { m.t.hidden = true; });
    }
  });

  /* ---------- Linha do tempo da análise ---------- */
  dash.draw('legenda', (el) => {
    const ev = dash.data('eventos');
    if (!VA.estado(el, ev, '—')) return;
    el.replaceChildren(...VA.temas(ev.data).map((t) => {
      const b = VA.el('button', 'va-leg' + (VA.tema === t ? ' va-on' : VA.tema ? ' va-off' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(VA.tema === t));
      b.setAttribute('data-fkey', 'tema:' + t);
      const sw = VA.el('span', 'va-sw'); sw.style.background = VA.cor(t, ev.data);
      b.append(sw, document.createTextNode(t));
      b.onclick = () => VA.act('tema:' + t, () => {
        VA.tema = VA.tema === t ? '' : t;
        const s = VA.sel ? ev.data.find((e) => e.id === VA.sel) : null;
        if (s && VA.tema && s.tema !== VA.tema) VA.sel = null;
      });
      return b;
    }));
  });
  dash.draw('timeline', {
    mount(el) { const w = VA.el('div'); const t = VA.el('div', 'va-tip'); t.hidden = true; el.replaceChildren(w, t); return {w, t}; },
    update(el, m) {
      VA.timeline(el, m.w, m.t, {
        label: 'Linha do tempo de marcos regulatórios de IA em saúde por agência, de 2024 a 2028',
        sel: VA.sel, op: (d) => (!VA.tema || d.tema === VA.tema ? 1 : 0.15),
        pick: (d) => VA.act('ev:' + d.id, () => { VA.sel = VA.sel === d.id ? null : d.id; })
      });
    }
  });
  dash.draw('detalhe', (el) => {
    const hint = document.getElementById('va-det-hint');
    const ev = dash.data('eventos');
    const e = ev.status === 'ok' && VA.sel ? ev.data.find((r) => r.id === VA.sel) : null;
    if (hint) hint.hidden = !!e;
    document.querySelectorAll('.js-limpar-sel').forEach((b) => { b.hidden = !e; });
    if (!e) { el.replaceChildren(); return; }
    const tags = VA.el('div', 'va-tags');
    [e.agencia, VA.fmt(e), e.status, e.forca, e.tema].forEach((t) => tags.append(VA.el('span', 'va-tag', t)));
    const meta = VA.el('div', 'va-meta', `Fonte ${String(e.tipo_fonte || '').toLowerCase()} · verificada em ${e.verificado ? VA.fmtData(e.verificado) : '—'}`);
    el.replaceChildren(VA.el('h3', null, e.titulo), tags, VA.el('p', 'va-det-text', e.resumo), meta);
    const u = VA.safeUrl(e.fonte);
    if (u) el.append(VA.link(u, 'Abrir fonte ↗'));
  });

  /* ---------- Frentes e matriz ---------- */
  dash.draw('frase-frentes', (el) => {
    const c = dash.data('maturidade_por_frente');
    if (!VA.estado(el, c, '—')) return;
    const rs = c.data.filter((r) => r.avaliadas >= 3).map((r) => Object.assign({}, r, {s: r.avancadas / r.avaliadas}));
    if (rs.length < 2) { el.textContent = '—'; return; }
    const top = rs.slice().sort((a, b) => b.s - a.s)[0];
    const low = rs.slice().sort((a, b) => a.s - b.s)[0];
    el.replaceChildren(document.createTextNode('Entre as frentes avaliadas em três ou mais agências, a mais madura é '), VA.el('b', null, top.dimensao),
      document.createTextNode(` (${top.avancadas} de ${top.avaliadas} em nível 2 ou 3), e a menos madura é `), VA.el('b', null, low.dimensao),
      document.createTextNode(` (${low.avancadas} de ${low.avaliadas}).`));
  });
  dash.draw('frentes', {
    mount(el) { const w = VA.el('div'); const t = VA.el('div', 'va-tip'); t.hidden = true; el.replaceChildren(w, t); return {w, t}; },
    update(el, m) {
      const c = dash.data('maturidade_por_frente');
      if (c.status === 'error') { el.classList.remove('dash-skeleton'); m.w.textContent = 'Não foi possível carregar o gráfico.'; return; }
      if (c.status !== 'ok') { m.w.textContent = '—'; return; }
      el.classList.remove('dash-skeleton');
      m.t.hidden = true;
      const rows = c.data;
      const W = Math.max(260, el.clientWidth), rowH = 36, top = 6, H = top + rows.length * rowH;
      const svg = d3.create('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
        .attr('aria-label', 'Barras horizontais: agências em nível 2 ou 3 sobre agências avaliadas, por frente regulatória');
      m.w.replaceChildren(svg.node());
      const labels = svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'va-strong').text((r) => r.dimensao);
      let maxw = 0; labels.each(function () { maxw = Math.max(maxw, this.getComputedTextLength()); });
      const narrow = W - maxw < 240;
      const ml = narrow ? 0 : Math.ceil(maxw) + 14, mr = narrow ? 70 : 140;
      const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.avaliadas) || 1]).range([ml, W - mr]);
      const yb = (i) => top + i * rowH + (narrow ? 18 : 8);
      const bh = narrow ? 12 : 18;
      labels.attr('x', narrow ? 0 : ml - 10).attr('y', (r, i) => (narrow ? top + i * rowH + 10 : yb(i) + bh / 2)).attr('dy', '0.35em').attr('text-anchor', narrow ? 'start' : 'end');
      svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', ml).attr('y', (r, i) => yb(i)).attr('height', bh)
        .attr('width', (r) => Math.max(0, x(r.avaliadas) - ml)).attr('rx', 3).style('fill', 'var(--cds-chart-muted)').style('opacity', 0.5);
      const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', ml).attr('y', (r, i) => yb(i)).attr('height', bh)
        .attr('width', (r) => Math.max(0, x(r.avancadas) - ml)).attr('rx', 3).style('fill', dash.colors[0]);
      svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'va-strong').attr('x', (r) => x(r.avaliadas) + 8)
        .attr('y', (r, i) => yb(i) + bh / 2).attr('dy', '0.35em')
        .text((r) => `${r.avancadas} de ${r.avaliadas}` + (r.nao_pesquisadas && !narrow ? ` · ${r.nao_pesquisadas} não pesq.` : ''));
      bars.on('mouseenter', (evt, r) => {
        const i = rows.indexOf(r);
        VA.tip(m.t, [VA.el('strong', null, r.dimensao), VA.el('div', 'va-tip-meta', `${r.avancadas} de ${r.avaliadas} avaliadas em nível 2 ou 3; ${r.nao_pesquisadas} não pesquisadas`)], x(r.avancadas), yb(i), W);
      }).on('mouseleave', () => { m.t.hidden = true; });
    }
  });
  dash.draw('f-comp', (sel) => {
    const a = dash.data('agencias');
    const nomes = a.status === 'ok' ? VA.ordem(a.data) : [];
    sel.replaceChildren(new Option('Nenhuma', ''), ...nomes.map((n) => new Option(n, n)));
    sel.value = VA.comp;
    sel.onchange = () => { VA.comp = sel.value; VA.redraw(); };
  });
  dash.draw('matriz', (el) => {
    const mt = dash.data('maturidade'), ag = dash.data('agencias');
    if (mt.status === 'error' || ag.status === 'error') { el.classList.remove('dash-skeleton'); el.textContent = 'Não foi possível carregar a matriz.'; return; }
    if (mt.status !== 'ok' || ag.status !== 'ok') { el.textContent = '—'; return; }
    el.classList.remove('dash-skeleton');
    const dims = Array.from(new Set(mt.data.map((r) => r.dimensao)));
    const pct = [10, 30, 55, 80];
    el.replaceChildren(...VA.ordem(ag.data).map((a) => {
      const row = VA.el('div', 'va-mrow' + (a === VA.comp ? ' va-hl' : ''));
      row.append(VA.el('div', 'va-mlabel', a));
      dims.forEach((d) => {
        const r = mt.data.find((x) => x.agencia === a && x.dimensao === d);
        const lvl = r && r.nivel != null ? Number(r.nivel) : null;
        const np = r && r.situacao === 'Não pesquisado';
        const key = a + '|' + d;
        const c = VA.el('button', 'va-cell' + (lvl == null ? (np ? ' va-np' : ' va-na') : '') + (VA.selMat === key ? ' va-cur' : ''));
        c.type = 'button';
        c.setAttribute('data-fkey', 'cell:' + key);
        c.setAttribute('aria-pressed', String(VA.selMat === key));
        c.setAttribute('aria-label', `${a}, ${d}: ${lvl == null ? (np ? 'não pesquisado' : 'não se aplica') : 'nível ' + lvl}`);
        if (lvl == null) {
          c.append(VA.el('b', null, np ? '?' : '—'), VA.el('small', null, np ? 'não pesquisado' : 'não se aplica'));
        } else {
          c.style.background = `color-mix(in srgb, ${dash.colors[0]} ${pct[lvl]}%, transparent)`;
          c.append(VA.el('b', null, String(lvl)), VA.el('small', null, VA.NIV[lvl] || ''));
        }
        c.onclick = () => VA.act('cell:' + key, () => { VA.selMat = VA.selMat === key ? null : key; });
        row.append(c);
      });
      return row;
    }));
  });
  dash.draw('detalhe-mat', (el) => {
    const hint = document.getElementById('va-mat-hint');
    const mt = dash.data('maturidade');
    let r = null;
    if (mt.status === 'ok' && VA.selMat) { const [a, d] = VA.selMat.split('|'); r = mt.data.find((x) => x.agencia === a && x.dimensao === d); }
    if (hint) hint.hidden = !!r;
    if (!r) { el.replaceChildren(); return; }
    const lvl = r.nivel != null ? Number(r.nivel) : null;
    const tags = VA.el('div', 'va-tags');
    [r.agencia, r.dimensao, lvl == null ? r.situacao : `Nível ${lvl} · ${VA.NIV[lvl]}`].forEach((t) => tags.append(VA.el('span', 'va-tag', t)));
    el.replaceChildren(tags, VA.el('p', 'va-det-text', r.nota));
    if (r.marco) {
      const b = VA.el('button', 'va-linkbtn', 'Ver o marco que sustenta este nível na linha do tempo →');
      b.type = 'button'; b.onclick = () => VA.irParaMarco(r.marco); el.append(b);
    }
  });

  /* ---------- Tabelas ---------- */
  dash.draw('tema-ativo', (el) => {
    const aviso = document.getElementById('va-filtro-aviso');
    if (aviso) aviso.hidden = !VA.tema;
    el.textContent = VA.tema || '';
  });
  const linhaVazia = (el, cols, msg) => { const tr = document.createElement('tr'); const td = VA.el('td', null, msg); td.colSpan = cols; tr.append(td); el.replaceChildren(tr); };
  dash.draw('proximos', (el) => {
    const ev = dash.data('eventos');
    if (ev.status !== 'ok') { linhaVazia(el, 5, ev.status === 'error' ? 'Não foi possível carregar os marcos.' : '—'); return; }
    const rows = ev.data.filter((e) => e.status !== 'Publicado' && (!VA.tema || e.tema === VA.tema)).sort((a, b) => (VA.ordData(a) < VA.ordData(b) ? -1 : 1));
    if (!rows.length) { linhaVazia(el, 5, 'Nenhum marco previsto neste tema.'); return; }
    el.replaceChildren(...rows.map((e) => {
      const tr = document.createElement('tr');
      [VA.fmt(e), e.agencia, e.titulo, e.forca, e.status].forEach((t, i) => tr.append(VA.el('td', i === 4 && e.status === 'A confirmar' ? 'va-st-conf' : null, t)));
      return tr;
    }));
  });
  dash.draw('todos', (el) => {
    const ev = dash.data('eventos');
    if (ev.status !== 'ok') { linhaVazia(el, 5, ev.status === 'error' ? 'Não foi possível carregar os marcos.' : '—'); return; }
    const rows = ev.data.slice().sort((a, b) => (VA.ordData(a) < VA.ordData(b) ? 1 : -1));
    el.replaceChildren(...rows.map((e) => {
      const tr = document.createElement('tr');
      [VA.fmt(e), e.agencia, e.titulo, e.forca].forEach((t) => tr.append(VA.el('td', null, t)));
      const td = VA.el('td');
      const u = VA.safeUrl(e.fonte);
      if (u) td.append(VA.link(u, e.tipo_fonte || 'Fonte'));
      tr.append(td);
      return tr;
    }));
  });

  /* ---------- Controles da história e da página ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const sec = document.getElementById('historia');
    const cta = document.getElementById('cta-historia');
    const steps = Array.from(document.querySelectorAll('.st-step'));
    const abrirBtns = Array.from(document.querySelectorAll('.js-abrir-historia'));
    const smooth = () => (VA.motion() ? 'smooth' : 'auto');
    const marcar = (i) => { ST.step = i; steps.forEach((s) => s.classList.toggle('st-active', Number(s.getAttribute('data-step')) === i)); };
    const abrir = (alvo) => {
      if (!sec) return;
      sec.hidden = false;
      if (cta) cta.hidden = true;
      abrirBtns.forEach((b) => b.setAttribute('aria-expanded', 'true'));
      ST.op = new Map();
      marcar(alvo && alvo.classList.contains('st-step') ? Number(alvo.getAttribute('data-step')) || 0 : 0);
      dash.setLink(alvo && alvo.id ? alvo.id : 'historia');
      requestAnimationFrame(() => {
        (alvo || sec).scrollIntoView({behavior: smooth(), block: 'start'});
        const t = document.getElementById('historia-titulo');
        if (t && !alvo) t.focus({preventScroll: true});
      });
    };
    const fechar = () => {
      if (!sec) return;
      sec.hidden = true;
      if (cta) cta.hidden = false;
      abrirBtns.forEach((b) => b.setAttribute('aria-expanded', 'false'));
      dash.setLink('prazos');
      const destino = document.getElementById('prazos');
      if (destino) destino.scrollIntoView({behavior: smooth(), block: 'start'});
      const t = document.getElementById('prazos-titulo');
      if (t) t.focus({preventScroll: true});
    };
    abrirBtns.forEach((b) => b.addEventListener('click', () => abrir()));
    document.querySelectorAll('.js-fechar-historia').forEach((b) => b.addEventListener('click', fechar));
    document.querySelectorAll('.js-limpar-sel').forEach((b) => b.addEventListener('click', () => { VA.sel = null; VA.redraw(); }));
    document.querySelectorAll('.js-limpar-tema').forEach((b) => b.addEventListener('click', () => { VA.tema = ''; VA.redraw(); }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (VA.sel || VA.selMat) { VA.sel = null; VA.selMat = null; VA.redraw(); }
    });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting || !sec || sec.hidden) return;
          const i = Number(en.target.getAttribute('data-step')) || 0;
          if (ST.step === i) return;
          marcar(i);
          if (en.target.id) dash.setLink(en.target.id);
          dash.draw('story-chart');
        });
      }, {rootMargin: '-45% 0px -45% 0px', threshold: 0});
      steps.forEach((s) => io.observe(s));
    }
    let estavaFechada = true;
    window.addEventListener('beforeprint', () => { if (!sec) return; estavaFechada = sec.hidden; sec.hidden = false; dash.draw('print-chart'); });
    window.addEventListener('afterprint', () => { if (sec && estavaFechada) sec.hidden = true; });
    const porHash = () => {
      const h = location.hash ? document.getElementById(location.hash.slice(1)) : null;
      if (h && sec && (h === sec || sec.contains(h))) abrir(h === sec ? null : h);
    };
    window.addEventListener('hashchange', porHash);
    porHash();
  });
})();
