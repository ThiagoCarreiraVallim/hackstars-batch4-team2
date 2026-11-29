"""Grafo analítico genérico (#101): gestores, diretoria, financeiro e TI perguntam e o agente
responde com as ferramentas do `/mcp` da API, com a identidade de quem pergunta.

Uso pelo agente do WhatsApp:

    responder = criar_responder(settings, modelo, checkpointer)
    AtendimentoGestor(backend, responder=responder)

Uso pelo chat web (#105, `POST /chat` em `rotas.py`):

    criar_chat_web(settings, modelo, checkpointer)
"""

from __future__ import annotations

from langchain_core.language_models import BaseChatModel
from langgraph.checkpoint.base import BaseCheckpointSaver

from agent.analitico.api import ApiDelegadaHttp, DelegadorHttp
from agent.analitico.atendimento import ResponderAnalitico
from agent.analitico.canal import Canal
from agent.analitico.grafo import construir_grafo
from agent.analitico.web import CanalWeb, ChatWeb
from agent.analitico.whatsapp import CanalWhatsApp
from agent.chat_web import ServicoChat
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


def criar_chat_web(
    settings: Settings, modelo: BaseChatModel, checkpointer: BaseCheckpointSaver
) -> ServicoChat:
    """Chat web (#105): o mesmo grafo, com o token delegado que a API manda a cada turno."""
    base = settings.backend_url.rstrip("/")
    return ServicoChat(
        chat=ChatWeb(construir_grafo(modelo, checkpointer), planejar=settings.agente_planejador),
        fabrica_api=lambda token: ApiDelegadaHttp(base, token),
    )


__all__ = [
    "CanalWeb",
    "CanalWhatsApp",
    "ChatWeb",
    "ResponderAnalitico",
    "ServicoChat",
    "construir_grafo",
    "criar_chat_web",
    "criar_responder",
    "disponivel",
]
