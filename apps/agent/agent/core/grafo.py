"""Grafo LangGraph: ReAct simples (modelo <-> tools) com histórico por número."""

from dataclasses import asdict
from typing import Annotated, Any, NotRequired, TypedDict

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AnyMessage, SystemMessage, trim_messages
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition

from agent.core.prompt import prompt_sistema
from agent.core.tools import contexto_de

ERRO_TOOL = (
    "Falha ao acessar o sistema da frota. Diga à pessoa que houve um problema "
    "e para tentar de novo em alguns minutos. Não invente dados."
)


class Estado(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    # registro esperando o "sim" (R10); vai para o checkpoint e sobrevive a reinícios
    pendente: NotRequired[dict[str, Any] | None]
    # OS aberta em silêncio no início da conversa (id, código, última atividade)
    atendimento: NotRequired[dict[str, Any] | None]


def construir_grafo(
    modelo: BaseChatModel,
    tools: list[BaseTool],
    checkpointer: BaseCheckpointSaver,
    max_mensagens: int = 24,
):
    modelo_com_tools = modelo.bind_tools(tools)

    async def agente(state: Estado, config: RunnableConfig) -> dict:
        ctx = contexto_de(config)
        historico = trim_messages(
            state["messages"],
            strategy="last",
            token_counter=len,
            max_tokens=max_mensagens,
            start_on="human",
            include_system=False,
        )
        resposta = await modelo_com_tools.ainvoke(
            [SystemMessage(prompt_sistema(ctx)), *historico], config
        )
        pend, at = ctx.sessao.pendente, ctx.sessao.atendimento
        return {
            "messages": [resposta],
            "pendente": asdict(pend) if pend else None,
            "atendimento": asdict(at) if at else None,
        }

    grafo = StateGraph(Estado)
    grafo.add_node("agente", agente)
    grafo.add_node("tools", ToolNode(tools, handle_tool_errors=ERRO_TOOL))
    grafo.add_edge(START, "agente")
    grafo.add_conditional_edges("agente", tools_condition, {"tools": "tools", END: END})
    grafo.add_edge("tools", "agente")
    return grafo.compile(checkpointer=checkpointer)
