"""Estado (vai para o checkpoint) e contexto do turno (não vai).

O token delegado mora só no `ContextoAnalitico`, dentro da `ApiDelegada`: o runtime context
do LangGraph não é serializado pelo checkpointer. Campo novo com credencial no `Estado` seria
o token no banco; `test_token_nao_vai_para_o_checkpoint` procura por ele.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Annotated, Any, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages

from agent.analitico.api import ApiDelegada, PerfilDelegado


@dataclass(frozen=True)
class ContextoAnalitico:
    api: ApiDelegada
    perfil: PerfilDelegado
    id_mensagem: str
    hoje: Callable[[], date]
    planejar: bool = False
    # limite de caracteres da resposta do modelo (o canal decide: WhatsApp = 900)
    limite: int = 900
    # sem `resumo_parcial`, o teto de voltas fecha direto, sem nova volta ao modelo
    resumo_parcial: bool = True
    # canal que grava (`origem` das escritas na API): whatsapp | web
    origem: str = "whatsapp"
    # resumo agendado (#104): só leituras; as escritas (CONFIRMABLE) nem vão ao modelo
    somente_leitura: bool = False


class Estado(TypedDict, total=False):
    """Da conversa: `messages` e `perfil`. Do turno (zerados no `hidratar`): o resto."""

    messages: Annotated[list[AnyMessage], add_messages]
    perfil: dict[str, Any]
    catalogo: list[dict[str, Any]]
    hoje: str
    plano: list[str]
    rodadas: int
    tentativas: int
    erros: list[dict[str, Any]]
    reflexoes: list[str]
    revalidacoes: int
    refazer: bool
    decisoes: dict[str, bool]
    encerrar: bool
    parcial: bool
    artefatos: list[dict[str, Any]]
    usadas: list[str]


def estado_do_turno() -> dict[str, Any]:
    return {
        "plano": [],
        "rodadas": 0,
        "tentativas": 0,
        "erros": [],
        "reflexoes": [],
        "revalidacoes": 0,
        "refazer": False,
        "decisoes": {},
        "encerrar": False,
        "parcial": False,
        "artefatos": [],
        "usadas": [],
    }
