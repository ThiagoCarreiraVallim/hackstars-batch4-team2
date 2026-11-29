"""Ferramenta local `montar_grafico` (#134): redesenha um artefato que já veio de uma consulta.

O modelo escolhe só o TIPO de gráfico e DE ONDE vêm os números (`fonte` = o `tool_call_id`
da chamada que trouxe o cartão). Os valores são copiados do artefato de origem, sem passar
pelo modelo; o nó `validar` continua exigindo que toda quantia da resposta exista num artefato.

- `bars`/`series` → o mesmo artefato com `visual`;
- `report` → `bars` com a coluna de rótulo (`categoria`) e a numérica (`valor`), herdando a
  unidade da coluna;
- `comparison` → `bars`; `metric` com `compare` → `bars` (o número e os de comparação).

Pizza, donut e radial pedem uma série só: num `bars` com várias séries, as barras de cada
categoria são somadas (o total por categoria) ou, com `serie`, fica só a escolhida.

A fonte é procurada nas mensagens do estado (o checkpointer guarda o `ToolMessage.artifact`):
"mostra isso em pizza" na rodada seguinte usa o cartão anterior sem consultar de novo. Se o
cartão já saiu do histórico, o prompt manda refazer a consulta e montar o gráfico.

Roda no agente, sem I/O, só leitura: no catálogo é do tipo `local`.
"""

from __future__ import annotations

import copy
import unicodedata
from collections.abc import Sequence
from typing import Any

from langchain_core.messages import BaseMessage, ToolMessage

from agent.analitico.api import ResultadoMcp
from agent.analitico.artefatos import (
    CIRCULARES,
    MAX_FATIAS,
    MAX_RADAR,
    MIN_RADAR,
    ROTULO_VISUAL,
    UNIDADES_MOEDA,
    VISUAIS_GRAFICO,
    normalizar,
    quantas_series,
    visuais_permitidos,
)

NOME = "montar_grafico"
TITULO = "Montar gráfico"
MAX_BARRAS = 500
MAX_ROTULO = 120
MAX_TITULO = 120
UNIDADES = {
    "centavos",
    "centavos_por_litro",
    "litros",
    "km",
    "km_por_litro",
    "percentual",
    "pontos",
    "quantidade",
    "dias",
}

DESCRICAO = (
    "Desenha como gráfico um cartão que JÁ veio nesta conversa, sem consultar de novo. Os "
    "números são copiados do cartão: você escolhe só o tipo e a fonte. fonte = id da chamada "
    "de ferramenta que trouxe o cartão. Serve para barras e séries (troca o tipo), tabelas "
    "(diga a coluna do rótulo em categoria e a numérica em valor), comparações e números com "
    "comparação. Pizza, donut e radial: uma série só (com várias, soma por categoria ou use "
    "serie). Radar: de 3 a 12 categorias. Empilhado: duas séries ou mais."
)

ESQUEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "fonte": {
            "type": "string",
            "description": "Id da chamada de ferramenta (tool_call_id) que trouxe o cartão",
        },
        "tipo": {"type": "string", "enum": list(VISUAIS_GRAFICO), "description": "Tipo"},
        "categoria": {
            "type": "string",
            "description": "Tabela: chave ou nome da coluna dos rótulos (ex.: filial)",
        },
        "valor": {
            "type": "string",
            "description": "Tabela: chave ou nome da coluna numérica (ex.: gasto)",
        },
        "serie": {
            "type": "string",
            "description": "Barras com várias séries: fica só esta (ex.: Combustível)",
        },
        "titulo": {"type": "string", "description": "Título do gráfico (até 120 caracteres)"},
    },
    "required": ["fonte", "tipo"],
}


def para_modelo() -> dict[str, Any]:
    return {
        "type": "function",
        "function": {"name": NOME, "description": DESCRICAO, "parameters": ESQUEMA},
    }


class ErroGrafico(Exception):
    """O gráfico não dá para montar (fonte sem números, tipo que não cabe). Vai ao modelo."""


def _limpo(texto: Any) -> str:
    sem = unicodedata.normalize("NFD", str(texto or "").strip().casefold())
    return "".join(c for c in sem if not unicodedata.combining(c))


def _numero(v: Any) -> float | int | None:
    if isinstance(v, bool) or not isinstance(v, int | float):
        return None
    return v


def _rotulo(v: Any) -> str:
    t = " ".join(str(v).split())
    return t if len(t) <= MAX_ROTULO else t[: MAX_ROTULO - 1].rstrip() + "…"


def artefatos_da_conversa(mensagens: Sequence[BaseMessage]) -> dict[str, dict[str, Any]]:
    """Os cartões da conversa por `tool_call_id` (só os que vieram sem erro)."""
    saida: dict[str, dict[str, Any]] = {}
    for m in mensagens:
        if isinstance(m, ToolMessage) and m.status != "error":
            a = normalizar(m.artifact)
            if a is not None:
                saida[m.tool_call_id] = a
    return saida


def _base(fonte: dict[str, Any]) -> dict[str, Any]:
    """Título, período, simulado e nota do cartão de origem."""
    return {
        k: copy.deepcopy(fonte[k])
        for k in ("title", "subtitle", "period", "simulado", "note")
        if k in fonte
    }


def _coluna(colunas: list[dict[str, Any]], pedido: str) -> dict[str, Any] | None:
    alvo = _limpo(pedido)
    return next(
        (c for c in colunas if alvo in (_limpo(c.get("key")), _limpo(c.get("label")))), None
    )


def _nomes(colunas: list[dict[str, Any]]) -> str:
    return ", ".join(f"{c.get('key')} ({c.get('label')})" for c in colunas)


def _de_report(fonte: dict[str, Any], categoria: str | None, valor: str | None) -> dict[str, Any]:
    colunas = [c for c in fonte.get("columns") or [] if isinstance(c, dict) and c.get("key")]
    linhas = [r for r in fonte.get("rows") or [] if isinstance(r, dict)]

    def numerica(c: dict[str, Any]) -> bool:
        return any(_numero(r.get(c["key"])) is not None for r in linhas)

    def textual(c: dict[str, Any]) -> bool:
        return any(isinstance(r.get(c["key"]), str) and r.get(c["key"]) for r in linhas)

    if categoria:
        col_cat = _coluna(colunas, categoria)
        if col_cat is None:
            raise ErroGrafico(f"A coluna {categoria!r} não existe. Colunas: {_nomes(colunas)}.")
    else:
        col_cat = next((c for c in colunas if textual(c)), None)
        if col_cat is None:
            raise ErroGrafico("A tabela não tem coluna de rótulo para o gráfico.")
    if valor:
        col_val = _coluna(colunas, valor)
        if col_val is None or not numerica(col_val):
            raise ErroGrafico(
                f"A coluna {valor!r} não é numérica. Numéricas: "
                f"{_nomes([c for c in colunas if numerica(c)]) or 'nenhuma'}."
            )
    else:
        numericas = [c for c in colunas if numerica(c) and c is not col_cat]
        if len(numericas) != 1:
            raise ErroGrafico(
                f"Diga em valor qual coluna desenhar. Numéricas: {_nomes(numericas) or 'nenhuma'}."
            )
        col_val = numericas[0]
    unidade = col_val.get("unit") if col_val.get("unit") in UNIDADES else "quantidade"
    bars = []
    for r in linhas:
        rotulo, v = r.get(col_cat["key"]), _numero(r.get(col_val["key"]))
        if rotulo in (None, "") or v is None:
            continue
        bars.append({"label": _rotulo(rotulo), "value": v})
    titulo = f"{fonte.get('title') or 'Tabela'}: {col_val.get('label') or col_val['key']}"
    return {
        **_base(fonte),
        "kind": "bars",
        "title": titulo[:MAX_TITULO],
        "unit": unidade,
        "bars": bars[:MAX_BARRAS],
    }


def _de_comparison(fonte: dict[str, Any]) -> dict[str, Any]:
    bars = [
        {"label": _rotulo(i.get("label")), "value": v}
        for i in fonte.get("items") or []
        if isinstance(i, dict) and i.get("label") and (v := _numero(i.get("value"))) is not None
    ]
    return {**_base(fonte), "kind": "bars", "unit": fonte.get("unit"), "bars": bars}


def _de_metric(fonte: dict[str, Any]) -> dict[str, Any]:
    unidade = fonte.get("unit")
    itens = [{"label": fonte.get("title") or "Valor", "value": fonte.get("value"), "unit": unidade}]
    itens += [c for c in fonte.get("compare") or [] if isinstance(c, dict)]
    bars = [
        {"label": _rotulo(i.get("label")), "value": v}
        for i in itens
        if i.get("unit") == unidade
        and i.get("label")
        and (v := _numero(i.get("value"))) is not None
    ]
    if len(bars) < 2:
        raise ErroGrafico("Esse número não tem com o que comparar no cartão (meta, média...).")
    return {**_base(fonte), "kind": "bars", "unit": unidade, "bars": bars}


def _uma_serie(a: dict[str, Any], serie: str | None) -> dict[str, Any]:
    """Um `bars` de várias séries numa só (pizza, donut e radial): a escolhida, ou o total
    de cada categoria."""
    if serie:
        alvo = _limpo(serie)
        bars = [b for b in a["bars"] if _limpo(b.get("series")) == alvo]
        if not bars:
            nomes = ", ".join(
                dict.fromkeys(str(b.get("series")) for b in a["bars"] if b.get("series"))
            )
            raise ErroGrafico(f"A série {serie!r} não está no cartão. Séries: {nomes}.")
        escolhida = bars[0].get("series")
        sub = f"{a.get('subtitle')} · {escolhida}" if a.get("subtitle") else str(escolhida)
        return {
            **{k: v for k, v in a.items() if k != "series"},
            "subtitle": sub[:200],
            "bars": [{k: v for k, v in b.items() if k != "series"} for b in bars],
        }
    somas: dict[str, float] = {}
    for b in a["bars"]:
        somas[b["label"]] = somas.get(b["label"], 0) + b["value"]
    total = {k: v for k, v in a.items() if k != "series"}
    total["bars"] = [{"label": k, "value": v} for k, v in somas.items()]
    total["note"] = " ".join(
        t for t in (a.get("note"), "Total de cada categoria (soma das séries).") if t
    )[:300]
    return total


def _validar(a: dict[str, Any]) -> None:
    """Os mesmos critérios dos artefatos: unidade conhecida, dinheiro em centavos inteiros."""
    if a.get("unit") not in UNIDADES:
        raise ErroGrafico("O cartão não tem unidade para o gráfico.")
    chave = "bars" if a["kind"] == "bars" else "points"
    itens = a.get(chave) or []
    if not itens:
        raise ErroGrafico("O cartão não tem números para desenhar.")
    if len(itens) > (MAX_BARRAS if chave == "bars" else 1000):
        raise ErroGrafico("Números demais para um gráfico; filtre a consulta antes.")
    if a["unit"] in UNIDADES_MOEDA and any(
        isinstance(i.get("value"), float) and not i["value"].is_integer() for i in itens
    ):
        raise ErroGrafico("Dinheiro vai em centavos inteiros.")


def _motivo(a: dict[str, Any], tipo: str) -> str:
    if a["kind"] == "series" and tipo not in (
        "barras",
        "barras_empilhadas",
        "linha",
        "area",
        "area_empilhada",
    ):
        return "no eixo do tempo só cabem linha, área e barras"
    if tipo in ("barras_empilhadas", "area_empilhada"):
        return "empilhado precisa de duas séries ou mais"
    if tipo == "radar":
        return f"radar precisa de {MIN_RADAR} a {MAX_RADAR} categorias"
    if tipo == "radial":
        return f"radial precisa de uma série, valores sem negativo e até {MAX_FATIAS} categorias"
    return (
        "pizza e donut precisam de uma série, valores sem negativo e de uma soma que seja um todo"
    )


def montar(
    fonte: dict[str, Any],
    tipo: str,
    *,
    categoria: str | None = None,
    valor: str | None = None,
    serie: str | None = None,
    titulo: str | None = None,
) -> dict[str, Any]:
    """O artefato do gráfico (cópia dos números da `fonte`) ou `ErroGrafico`."""
    if tipo not in VISUAIS_GRAFICO:
        raise ErroGrafico(f"Tipo desconhecido. Use um destes: {', '.join(VISUAIS_GRAFICO)}.")
    kind = fonte.get("kind")
    if kind in ("bars", "series"):
        novo = copy.deepcopy(fonte)
    elif kind == "report":
        novo = _de_report(fonte, categoria, valor)
    elif kind == "comparison":
        novo = _de_comparison(fonte)
    elif kind == "metric":
        novo = _de_metric(fonte)
    else:
        raise ErroGrafico("Esse cartão não vira gráfico (lista, linha do tempo ou arquivo).")
    if novo["kind"] == "bars" and quantas_series(novo) > 1 and (tipo in CIRCULARES or serie):
        novo = _uma_serie(novo, serie)
    t = " ".join(str(titulo or "").split())
    if t:
        novo["title"] = t[:MAX_TITULO]
    _validar(novo)
    permitidos = visuais_permitidos(novo)
    if tipo not in permitidos:
        cabem = ", ".join(ROTULO_VISUAL[v] for v in permitidos)
        motivo = _motivo(novo, tipo)
        raise ErroGrafico(
            f"{ROTULO_VISUAL[tipo].capitalize()} não cabe aqui: {motivo}. Cabem: {cabem}."
        )
    novo["visual"] = tipo
    return novo


def _erro(texto: str) -> ResultadoMcp:
    return ResultadoMcp(texto=f"[INVALID_INPUT] {texto}", erro=True, categoria="INVALID_INPUT")


def executar(args: dict[str, Any], mensagens: Sequence[BaseMessage]) -> ResultadoMcp:
    """A chamada do modelo: acha a fonte na conversa e monta o gráfico."""
    cartoes = artefatos_da_conversa(mensagens)
    fonte_id = str(args.get("fonte") or "").strip()
    fonte = cartoes.get(fonte_id)
    if fonte is None:
        lista = "; ".join(
            f"{i} ({a.get('title')}, {a.get('kind')})"
            for i, a in cartoes.items()
            if a.get("kind") != "file"
        )
        return _erro(
            "Esse cartão não está nesta conversa. "
            + (f"Cartões: {lista}." if lista else "Consulte o dado antes e use o id da chamada.")
        )

    def texto(chave: str) -> str | None:
        v = args.get(chave)
        return v.strip() if isinstance(v, str) and v.strip() else None

    try:
        a = montar(
            fonte,
            str(args.get("tipo") or ""),
            categoria=texto("categoria"),
            valor=texto("valor"),
            serie=texto("serie"),
            titulo=texto("titulo"),
        )
    except ErroGrafico as exc:
        return _erro(str(exc))
    n = len(a.get("bars") or a.get("points") or [])
    return ResultadoMcp(
        texto=f"Gráfico de {ROTULO_VISUAL[a['visual']]} montado com os números do cartão "
        f"“{fonte.get('title')}” ({n} valores). A pessoa vê o gráfico logo abaixo: não repita "
        "os números, cite só o principal se precisar.",
        artefato=a,
    )
