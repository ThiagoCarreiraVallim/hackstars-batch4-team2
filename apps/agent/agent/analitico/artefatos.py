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
