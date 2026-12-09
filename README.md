# Radar Regulatório de IA em Saúde

Como as 10 principais agências do mundo estão regulando inteligência artificial e machine learning em saúde: o que já é regra, o que ainda é rascunho e os prazos de adequação até 2028.

**Acesse:** https://vicentelimax.github.io/radar-ia-saude/

Agências acompanhadas: FDA (EUA), EMA e Comissão Europeia (UE), MHRA e NICE (Reino Unido), Health Canada, TGA (Austrália), PMDA/MHLW (Japão), NMPA (China), ANVISA com o contexto brasileiro (CFM e Congresso) e OMS/IMDRF.

## O que tem na página

- **História em 9 capítulos** sobre uma linha do tempo que destaca cada agência e termina com o que cada tipo de empresa precisa preparar.
- **Prazos de adequação** vinculantes, com quem é afetado e quantos dias faltam.
- **Marcos por agência e força**: lei, guidance final, rascunho ou sinal.
- **Linha do tempo interativa** por agência e tema, com detalhe e fonte de cada marco.
- **Matriz de maturidade** em seis frentes (ciclo de vida/PCCP, IA generativa, enquadramento de software, medicamentos, sandbox e HTA), com a justificativa de cada nível.
- **Metodologia, glossário e lista completa de fontes.**

## Estrutura

```
index.html            página
assets/app.js         gráficos e interações (D3 v7)
assets/dash.js        carrega os dados e redesenha os gráficos
assets/styles.css     estilos
data/eventos.json     marcos regulatórios (com fonte, força e data de verificação)
data/maturidade.json  níveis 0–3 por agência e frente, com o marco que sustenta cada nível
data/prazos.json      prazos de adequação vinculantes
data/agencias.json    agências e resumo da posição de cada uma
data/meta.json        data da última verificação
scripts/validate.py   validação dos dados (roda no GitHub Actions a cada PR)
```

Não há build nem backend: é um site estático servido pelo GitHub Pages.

## Como atualizar

Os dados são revisados uma vez por mês. Cada atualização chega como pull request com o que mudou e as fontes; o Actions valida os arquivos, e a mudança só vai ao ar depois do merge.

Para editar à mão:

1. Altere os arquivos em `data/` (campos e valores aceitos estão em `scripts/validate.py`).
2. Atualize `verificado` em `data/meta.json`.
3. Rode `python scripts/validate.py`.
4. Para ver localmente: `python -m http.server` na pasta do projeto e abra `http://localhost:8000`.

## Metodologia e limites

- A lista de marcos é seletiva, não exaustiva. Cada marco indica se a fonte é oficial ou secundária; a preferência é sempre pela oficial.
- Os níveis de maturidade são uma avaliação do autor, feita com apoio de IA a partir das fontes públicas listadas. Não são classificação oficial de nenhuma agência.
- Conteúdo informativo. Não é aconselhamento jurídico nem regulatório.

## Autor

[Vicente Lima](https://vicentelimax.github.io/) · Data & Analytics

O código está sob a licença MIT (veja `LICENSE`). Textos e dados: © Vicente Lima.
