/*
 * dash.js — runtime mínimo para o Radar.
 * Carrega os JSON de /data, calcula valores derivados (dash.calc) e
 * redesenha cada elemento [data-draw] quando os dados chegam, quando a
 * largura muda ou quando um elemento escondido (hidden) aparece.
 */
(function () {
  const DATASETS = ['eventos', 'agencias', 'maturidade', 'prazos', 'meta'];
  const sets = {};
  const calcs = {};
  const draws = {};
  const cache = new Map();
  const widths = new WeakMap();

  DATASETS.forEach((id) => { sets[id] = {status: 'loading', data: []}; });

  function calcValue(id) {
    const c = calcs[id];
    const ins = c.inputs.map((i) => dash.data(i));
    if (ins.some((x) => x.status === 'error')) return {status: 'error', data: null};
    if (ins.some((x) => x.status !== 'ok')) return {status: 'loading', data: null};
    try {
      return {status: 'ok', data: c.fn(...ins.map((x) => x.data))};
    } catch (e) {
      console.error('calc', id, e);
      return {status: 'error', data: null};
    }
  }

  function visible(el) { return el.isConnected && !el.closest('[hidden]'); }

  function runEl(name, el) {
    const d = draws[name];
    if (!d || !visible(el)) return;
    try {
      if (typeof d.def === 'function') {
        d.def(el);
      } else {
        if (!d.made.has(el)) {
          el.replaceChildren();
          d.made.set(el, d.def.mount ? d.def.mount(el) : undefined);
        }
        if (d.def.update) d.def.update(el, d.made.get(el));
      }
    } catch (e) {
      console.error('draw', name, e);
    }
  }

  function run(name) {
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => runEl(name, el));
  }

  function runAll() {
    cache.clear();
    Object.keys(draws).forEach(run);
  }

  const dash = {
    colors: ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'],
    data(id) {
      if (calcs[id]) {
        if (!cache.has(id)) cache.set(id, calcValue(id));
        return cache.get(id);
      }
      return sets[id] || {status: 'missing', data: []};
    },
    calc(id, def) { calcs[id] = def; },
    draw(name, def) {
      if (def === undefined) { run(name); return; }
      draws[name] = {def, made: new WeakMap()};
    },
    setLink(id) {
      try { history.replaceState(null, '', '#' + id); } catch (e) { /* ignore */ }
    }
  };
  window.dash = dash;

  function load() {
    DATASETS.forEach((id) => {
      fetch(`data/${id}.json`, {cache: 'no-cache'})
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d) => { sets[id] = {status: 'ok', data: d}; })
        .catch((e) => { console.error('dataset', id, e); sets[id] = {status: 'error', data: []}; })
        .finally(runAll);
    });
  }

  function observe() {
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver((entries) => {
        entries.forEach((en) => {
          const el = en.target;
          const w = Math.round(en.contentRect.width);
          if (widths.get(el) === w) return;
          const first = !widths.has(el);
          widths.set(el, w);
          if (!first) runEl(el.getAttribute('data-draw'), el);
        });
      });
      document.querySelectorAll('[data-draw]').forEach((el) => ro.observe(el));
    }
    const mo = new MutationObserver((muts) => {
      muts.forEach((m) => {
        if (m.attributeName !== 'hidden' || m.target.hidden) return;
        m.target.querySelectorAll('[data-draw]').forEach((el) => runEl(el.getAttribute('data-draw'), el));
      });
    });
    mo.observe(document.body, {attributes: true, attributeFilter: ['hidden'], subtree: true});
  }

  document.addEventListener('DOMContentLoaded', () => {
    runAll();
    observe();
    load();
  });
})();
