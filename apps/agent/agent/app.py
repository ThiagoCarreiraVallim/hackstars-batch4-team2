"""App FastAPI: webhook da Evolution API → agente → resposta no WhatsApp.

Rodar: `uv run uvicorn agent.app:app --port 8000`.
"""

from __future__ import annotations

import hmac
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request

from agent.config import Settings, get_settings
from agent.contrato import MensagemRecebida, Responder
from agent.whatsapp.evolution import EvolutionClient
from agent.whatsapp.processamento import CacheDedupe, ClienteWhatsApp, processar
from agent.whatsapp.webhook import numero_permitido, parse_webhook

log = logging.getLogger(__name__)


async def _responder_padrao(msg: MensagemRecebida) -> str:
    # import tardio: o agente (LangGraph) só carrega quando a primeira mensagem chega
    from agent.core import responder

    return await responder(msg)


def criar_app(
    *,
    settings: Settings | None = None,
    cliente: ClienteWhatsApp | None = None,
    responder: Responder | None = None,
    dedupe: CacheDedupe | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    evolution = cliente or EvolutionClient.from_settings(settings)
    responder = responder or _responder_padrao
    dedupe = dedupe or CacheDedupe()
    aceitos = settings.numeros_aceitos  # None = todos (produção sem allowlist)

    def aceita(numero: str) -> bool:
        return aceitos is None or (bool(aceitos) and numero_permitido(numero, aceitos))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        if isinstance(evolution, EvolutionClient):
            await evolution.fechar()
        if responder is _responder_padrao:
            from agent.core import encerrar

            await encerrar()  # fecha o pool do Postgres do checkpointer

    app = FastAPI(title="Agente WhatsApp da frota", lifespan=lifespan)

    def conferir_token(request: Request) -> None:
        if not settings.webhook_token:
            return
        recebido = request.headers.get("x-webhook-token") or request.query_params.get("token")
        if not recebido or not hmac.compare_digest(recebido, settings.webhook_token):
            raise HTTPException(status_code=401, detail="token invalido")

    @app.get("/saude")
    async def saude() -> dict[str, str | int]:
        # só a contagem: os números são dado pessoal (LGPD)
        resp: dict[str, str | int] = {"status": "ok", "ambiente": settings.agente_ambiente}
        resp["numeros_aceitos"] = "todos" if aceitos is None else len(aceitos)
        return resp

    @app.post("/webhook/evolution")
    @app.post("/webhook/evolution/{evento}")  # webhook por eventos (byEvents=true)
    async def webhook(request: Request, tarefas: BackgroundTasks) -> dict[str, int]:
        conferir_token(request)
        try:
            payload = await request.json()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="json invalido") from exc
        aceitas = ignoradas = 0
        for ev in parse_webhook(payload):
            if not aceita(ev.msg.numero):
                log.info("numero fora da lista id=%s", ev.msg.id_mensagem)
                ignoradas += 1
                continue
            if dedupe.ja_visto(ev.msg.id_mensagem):
                ignoradas += 1
                continue
            log.info("mensagem aceita id=%s midia=%s", ev.msg.id_mensagem, ev.msg.midia is not None)
            tarefas.add_task(processar, ev, evolution, responder)
            aceitas += 1
        return {"aceitas": aceitas, "ignoradas": ignoradas}

    return app


def configurar_logs() -> None:
    """Logs do agente no stdout do container (o uvicorn só configura os dele). LGPD: as
    mensagens de log levam id e etapa, nunca número, nome ou texto."""
    logging.basicConfig(
        level=os.environ.get("LOG_LEVEL", "INFO").upper(),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    for barulhento in ("httpx", "httpcore", "openai"):
        logging.getLogger(barulhento).setLevel(logging.WARNING)


def __getattr__(nome: str) -> FastAPI:
    # `agent.app:app` criado sob demanda (importar o módulo não lê o .env)
    if nome == "app":
        global app
        configurar_logs()
        app = criar_app()
        return app
    raise AttributeError(nome)
