"""Quais ferramentas o modelo vê e como cada uma roda.

- READ_ONLY: as do `tools/list` com `readOnlyHint` True. Rodam direto, em paralelo.
- CONFIRMABLE: as escritas de `escrita.py` que o papel permite. Param no `portao`.
- LOCAL: rodam no próprio agente, sem I/O e só de leitura (`montar_grafico`, #134: redesenha
  um cartão da conversa). Só no chat web (no WhatsApp o gráfico é o PNG do `gerar_grafico`) e
  para quem tem alguma consulta; rodam direto, como as leituras.
- RESTRICTED: todo o resto (anotação ausente ou diferente de True). Nunca vão ao modelo.

Falha fechada: a checagem é por identidade com True, então "true" ou 1 não passam.
O catálogo vai para o estado como dicionários simples (o checkpoint serializa sem esforço).
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any, Literal

from agent.analitico import graficos
from agent.analitico.api import FerramentaMcp, PerfilDelegado
from agent.analitico.escrita import ESCRITAS, Escrita

Tipo = Literal["leitura", "confirmavel", "local"]

# (nome, título, função para o modelo) das ferramentas locais (#134)
LOCAIS: tuple[tuple[str, str, dict[str, Any]], ...] = (
    (graficos.NOME, graficos.TITULO, graficos.para_modelo()),
)


def montar_catalogo(
    mcp: Iterable[FerramentaMcp],
    perfil: PerfilDelegado,
    escritas: Iterable[Escrita] = ESCRITAS,
    locais: Iterable[tuple[str, str, dict[str, Any]]] = (),
) -> list[dict[str, Any]]:
    catalogo: list[dict[str, Any]] = [
        {
            "nome": f.nome,
            "titulo": f.titulo,
            "tipo": "leitura",
            "funcao": f.para_modelo(),
        }
        for f in mcp
        if f.somente_leitura
    ]
    vistos = {c["nome"] for c in catalogo}
    catalogo += [
        {"nome": e.nome, "titulo": e.titulo, "tipo": "confirmavel", "funcao": e.para_modelo()}
        for e in escritas
        if e.permitida(perfil) and e.nome not in vistos
    ]
    vistos = {c["nome"] for c in catalogo}
    # só para quem já tem alguma consulta: sem dado, não há o que desenhar
    if any(c["tipo"] == "leitura" for c in catalogo):
        catalogo += [
            {"nome": nome, "titulo": titulo, "tipo": "local", "funcao": funcao}
            for nome, titulo, funcao in locais
            if nome not in vistos
        ]
    return catalogo


def nomes_por_tipo(catalogo: Iterable[dict[str, Any]], tipo: Tipo) -> set[str]:
    return {c["nome"] for c in catalogo if c.get("tipo") == tipo}


def titulos(catalogo: Iterable[dict[str, Any]]) -> dict[str, str]:
    return {c["nome"]: c.get("titulo") or c["nome"] for c in catalogo}


def escrita(nome: str, escritas: Iterable[Escrita] = ESCRITAS) -> Escrita | None:
    return next((e for e in escritas if e.nome == nome), None)
