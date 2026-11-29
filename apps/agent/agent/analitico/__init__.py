"""Grafo analítico genérico (#101): gestores, diretoria, financeiro e TI perguntam e o agente
responde com as ferramentas do `/mcp` da API, com a identidade de quem pergunta.

Uso pelo agente do WhatsApp:

    responder = criar_responder(settings, modelo, checkpointer)
    AtendimentoGestor(backend, responder=responder)
"""

from __future__ import annotations

from langchain_core.language_models import BaseChatModel
from langgraph.checkpoint.base import BaseCheckpointSaver

from agent.analitico.api import ApiDelegadaHttp, DelegadorHttp
from agent.analitico.atendimento import ResponderAnalitico
from agent.analitico.canal import Canal
from agent.analitico.grafo import construir_grafo
from agent.analitico.whatsapp import CanalWhatsApp
from agent.config import Settings


def disponivel(settings: Settings) -> bool:
    """O grafo precisa da API real (o `/mcp` não existe no mock)."""
    modo = settings.backend_modo.strip().lower()
    return modo in ("api", "http") and bool(settings.backend_url and settings.backend_token)


def criar_responder(
    settings: Settings,
    modelo: BaseChatModel,
    checkpointer: BaseCheckpointSaver,
    canal: Canal | None = None,
) -> ResponderAnalitico:
    base = settings.backend_url.rstrip("/")
    if canal is None:
        # import tardio: só o canal do WhatsApp conhece a Evolution (relatórios como anexo)
        from agent.whatsapp.evolution import EvolutionClient

        canal = CanalWhatsApp(enviador=EvolutionClient.from_settings(settings))
    return ResponderAnalitico(
        construir_grafo(modelo, checkpointer),
        DelegadorHttp(base, settings.backend_token),
        lambda token: ApiDelegadaHttp(base, token),
        canal,
        planejar=settings.agente_planejador,
    )


__all__ = [
    "CanalWhatsApp",
    "ResponderAnalitico",
    "construir_grafo",
    "criar_responder",
    "disponivel",
]
