"""Valida os arquivos de dados do Radar antes de publicar.

Uso: python scripts/validate.py
Sai com código 1 e lista os problemas se algum arquivo estiver inconsistente.
"""
import json
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
DATA_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
STATUS = {"Publicado", "Previsto", "A confirmar"}
FORCAS = {"Lei ou norma vinculante", "Guidance final", "Rascunho ou consulta", "Sinal ou relatório"}
PRECISOES = {"dia", "mês", "periodo", "ano", "sem data"}
TIPOS = {"Oficial", "Secundária"}
SITUACOES = {"Avaliado", "Não se aplica", "Não pesquisado"}

erros = []


def load(nome):
    try:
        return json.loads((DATA / nome).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        erros.append(f"{nome}: não é JSON válido ({e})")
        return None


eventos = load("eventos.json") or []
agencias = load("agencias.json") or []
maturidade = load("maturidade.json") or []
prazos = load("prazos.json") or []
meta = load("meta.json") or {}

nomes = {a.get("agencia") for a in agencias}
ids = set()
for e in eventos:
    eid = e.get("id", "?")
    if eid in ids:
        erros.append(f"eventos: id repetido {eid}")
    ids.add(eid)
    if e.get("agencia") not in nomes:
        erros.append(f"eventos {eid}: agência desconhecida {e.get('agencia')!r}")
    if e.get("status") not in STATUS:
        erros.append(f"eventos {eid}: status inválido {e.get('status')!r}")
    if e.get("forca") not in FORCAS:
        erros.append(f"eventos {eid}: força inválida {e.get('forca')!r}")
    if e.get("precisao") not in PRECISOES:
        erros.append(f"eventos {eid}: precisão inválida {e.get('precisao')!r}")
    if e.get("tipo_fonte") not in TIPOS:
        erros.append(f"eventos {eid}: tipo_fonte inválido {e.get('tipo_fonte')!r}")
    if e.get("precisao") == "sem data":
        if e.get("data"):
            erros.append(f"eventos {eid}: 'sem data' não deve ter data")
    elif not DATA_RE.match(str(e.get("data", ""))):
        erros.append(f"eventos {eid}: data inválida {e.get('data')!r}")
    if e.get("precisao") == "periodo" and not DATA_RE.match(str(e.get("inicio", ""))):
        erros.append(f"eventos {eid}: período sem início")
    if not str(e.get("fonte", "")).startswith("https://"):
        erros.append(f"eventos {eid}: fonte precisa ser https")
    if e.get("verificado") and not DATA_RE.match(e["verificado"]):
        erros.append(f"eventos {eid}: verificado inválido")

for r in maturidade:
    chave = f"{r.get('agencia')} / {r.get('dimensao')}"
    if r.get("agencia") not in nomes:
        erros.append(f"maturidade {chave}: agência desconhecida")
    if r.get("situacao") not in SITUACOES:
        erros.append(f"maturidade {chave}: situação inválida")
    if r.get("situacao") == "Avaliado" and r.get("nivel") not in (0, 1, 2, 3):
        erros.append(f"maturidade {chave}: nível deve ser 0 a 3")
    if r.get("situacao") != "Avaliado" and r.get("nivel") is not None:
        erros.append(f"maturidade {chave}: nível deve ser null quando não avaliado")
    if r.get("marco") and r["marco"] not in ids:
        erros.append(f"maturidade {chave}: marco {r['marco']} não existe em eventos")

for p in prazos:
    if not DATA_RE.match(str(p.get("data", ""))):
        erros.append(f"prazos {p.get('id')}: data inválida")
    if p.get("agencia") not in nomes:
        erros.append(f"prazos {p.get('id')}: agência desconhecida")

if not DATA_RE.match(str(meta.get("verificado", ""))):
    erros.append("meta: 'verificado' precisa ser AAAA-MM-DD")

if erros:
    print("Problemas encontrados:")
    print("\n".join(f"- {x}" for x in erros))
    sys.exit(1)
print(f"OK: {len(eventos)} marcos, {len(agencias)} agências, {len(maturidade)} células de maturidade, {len(prazos)} prazos.")
