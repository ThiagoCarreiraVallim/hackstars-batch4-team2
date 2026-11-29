"""Artefatos tipados das ferramentas (`structuredContent` do `/mcp`, schema em
`packages/domain/src/artefatos.ts`).

O artefato fica no estado do grafo e no `ToolMessage.artifact`, fora do contexto do modelo:
o modelo lê só o texto curto, e o canal desenha o número inteiro, sem transcrição.

Lista fechada de formatos, cada um com um campo obrigatório próprio. `kind` desconhecido
ou sem o campo é descartado (melhor sem cartão do que com cartão torto).
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

CAMPO_OBRIGATORIO = {
    "metric": "value",
    "bars": "bars",
    "series": "points",
    "report": "columns",
    "comparison": "items",
    "list": "items",
    "timeline": "events",
    "file": "url",
}

UNIDADES_MOEDA = {"centavos", "centavos_por_litro"}

# --- tipo de gráfico (#134) -------------------------------------------------------------------
# Espelho mínimo de `packages/domain/src/artefatos.ts` (`VISUAIS_GRAFICO`) e de
# `regras/visual-grafico.ts`. `tests/test_analitico_graficos.py` lê o TypeScript e confere.

VISUAIS_GRAFICO = (
    "barras",
    "barras_horizontais",
    "barras_empilhadas",
    "linha",
    "area",
    "area_empilhada",
    "pizza",
    "donut",
    "radar",
    "radial",
)
# eixo de tempo (`series`): só os tipos de evolução
VISUAIS_SERIES = ("barras", "barras_empilhadas", "linha", "area", "area_empilhada")
CIRCULARES = ("pizza", "donut", "radial")
MAX_FATIAS = 8
MIN_RADAR = 3
MAX_RADAR = 12
MAX_BARRAS_EM_PE = 6
MAX_ROTULO_EM_PE = 12
# a soma das partes é um todo de verdade (pizza = partes de um todo)
UNIDADES_SOMAVEIS = {"centavos", "litros", "km", "quantidade", "dias"}
ROTULO_VISUAL = {
    "barras": "barras",
    "barras_horizontais": "barras horizontais",
    "barras_empilhadas": "barras empilhadas",
    "linha": "linha",
    "area": "área",
    "area_empilhada": "área empilhada",
    "pizza": "pizza",
    "donut": "donut",
    "radar": "radar",
    "radial": "radial",
}


def _itens_grafico(a: dict[str, Any]) -> list[tuple[str, float | None, str | None]]:
    """(categoria, valor, série) de um `bars` ou `series`."""
    chave, rotulo = ("bars", "label") if a.get("kind") == "bars" else ("points", "x")
    saida = []
    for i in a.get(chave) or []:
        if isinstance(i, dict):
            serie = i.get("series") if isinstance(i.get("series"), str) else None
            saida.append((str(i.get(rotulo) or ""), _numero(i.get("value")), serie))
    return saida


def quantas_series(a: dict[str, Any]) -> int:
    itens = _itens_grafico(a)
    nomes = [s for s in a.get("series") or [] if isinstance(s, str)]
    if not nomes and not any(s for _, _, s in itens):
        return 1
    return len({*nomes, *(s or str(a.get("title") or "") for _, _, s in itens)})


def categorias_do_grafico(a: dict[str, Any]) -> list[str]:
    return list(dict.fromkeys(c for c, _, _ in _itens_grafico(a)))


def soma_faz_sentido(unidade: Any, valores: list[float]) -> bool:
    if unidade in UNIDADES_SOMAVEIS:
        return True
    return unidade == "percentual" and abs(sum(valores) - 100) <= 1


def visual_padrao(a: dict[str, Any]) -> str:
    if a.get("kind") == "series":
        return "linha"
    cats = categorias_do_grafico(a)
    deitadas = len(cats) > MAX_BARRAS_EM_PE or any(len(c) > MAX_ROTULO_EM_PE for c in cats)
    return "barras_horizontais" if deitadas else "barras"


def visuais_permitidos(a: dict[str, Any]) -> list[str]:
    """Os tipos que cabem nos dados (mesmas regras de `visuaisPermitidos` do domain)."""
    if a.get("kind") not in ("bars", "series"):
        return []
    base = VISUAIS_GRAFICO if a.get("kind") == "bars" else VISUAIS_SERIES
    padrao = visual_padrao(a)
    series = quantas_series(a)
    n = len(categorias_do_grafico(a))
    valores = [v for _, v, _ in _itens_grafico(a) if v is not None]
    positivos = bool(valores) and all(v >= 0 for v in valores) and any(v > 0 for v in valores)

    def cabe(v: str) -> bool:
        if v == padrao:
            return True
        if n == 0:
            return False
        if v in ("barras_empilhadas", "area_empilhada"):
            return series >= 2
        if v in ("pizza", "donut"):
            return series == 1 and positivos and soma_faz_sentido(a.get("unit"), valores)
        if v == "radial":
            return series == 1 and positivos and n <= MAX_FATIAS
        if v == "radar":
            return MIN_RADAR <= n <= MAX_RADAR
        return True

    return [v for v in base if cabe(v)]


def visual_efetivo(a: dict[str, Any], pedido: str | None = None) -> str:
    pedido = pedido if pedido is not None else a.get("visual")
    return pedido if pedido in visuais_permitidos(a) else visual_padrao(a)


def normalizar(estruturado: Any) -> dict[str, Any] | None:
    """O artefato, ou None quando a carga não é um dos formatos."""
    if not isinstance(estruturado, dict) or not estruturado:
        return None
    kind = estruturado.get("kind")
    if not isinstance(kind, str) or kind not in CAMPO_OBRIGATORIO:
        return None
    if CAMPO_OBRIGATORIO[kind] not in estruturado:
        return None
    if kind == "report" and "rows" not in estruturado:
        return None
    return dict(estruturado)


def _numero(valor: Any) -> float | None:
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        return None
    return float(valor)


def _par(valor: Any, unidade: Any) -> Iterator[tuple[str, float]]:
    """('moeda', reais) ou ('percentual', pontos) de um valor com unidade."""
    n = _numero(valor)
    if n is None or not isinstance(unidade, str):
        return
    if unidade in UNIDADES_MOEDA:
        yield "moeda", n / 100
    elif unidade == "percentual":
        yield "percentual", n


def quantias_do_artefato(a: dict[str, Any]) -> Iterator[tuple[str, float]]:
    """Toda quantia em dinheiro (em reais) e todo percentual que o artefato traz."""
    kind = a.get("kind")
    unidade = a.get("unit")
    if kind == "metric":
        yield from _par(a.get("value"), unidade)
        change = a.get("change")
        if isinstance(change, dict):
            yield from _par(change.get("value"), change.get("unit"))
        for c in a.get("compare") or []:
            if isinstance(c, dict):
                yield from _par(c.get("value"), c.get("unit"))
    elif kind in ("bars", "series", "comparison"):
        chave = {"bars": "bars", "series": "points", "comparison": "items"}[kind]
        for item in a.get(chave) or []:
            if isinstance(item, dict):
                yield from _par(item.get("value"), unidade)
        if kind in ("bars", "comparison"):
            # o total das barras também é número da ferramenta
            soma = sum(
                n
                for i in a.get(chave) or []
                if isinstance(i, dict) and (n := _numero(i.get("value")))
            )
            yield from _par(soma, unidade)
    elif kind == "report":
        colunas = [c for c in a.get("columns") or [] if isinstance(c, dict)]
        linhas = [r for r in a.get("rows") or [] if isinstance(r, dict)]
        if isinstance(a.get("totals"), dict):
            linhas.append(a["totals"])
        for linha in linhas:
            for c in colunas:
                yield from _par(linha.get(c.get("key")), c.get("unit"))
    elif kind == "list":
        for item in a.get("items") or []:
            for f in (item.get("fields") or []) if isinstance(item, dict) else []:
                if isinstance(f, dict):
                    yield from _par(f.get("value"), f.get("unit"))
