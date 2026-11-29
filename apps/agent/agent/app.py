"""App FastAPI: webhook da Evolution API → agente → resposta no WhatsApp.

Rodar: `uv run uvicorn agent.app:app --port 8000`.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import os
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request

from agent.chat_web import ObterServico, criar_rotas, obter_servico_padrao
from agent.config import Settings, get_settings
from agent.contrato import MensagemRecebida, Responder
from agent.lembretes import (
    CondutorLembrete,
    PedidoLembretes,
    ProcessarLembretes,
    processar_lembretes,
)
from agent.notificacoes import (
    ItemNotificacao,
    PedidoNotificacoes,
    ProcessarNotificacoes,
    processar_notificacoes,
)
from agent.notificacoes_registro import RegistroNotificacoes, criar_registro
from agent.resumos import ItemResumo, PedidoResumos, ProcessarResumos, processar_resumos
from agent.whatsapp.evolution import EvolutionClient
from agent.whatsapp.processamento import CacheDedupe, ClienteWhatsApp, processar
from agent.whatsapp.transcricao import Transcrever, criar_transcritor
from agent.whatsapp.webhook import numero_permitido, parse_webhook

log = logging.getLogger(__name__)

DIA_S = 24 * 3600


async def _responder_padrao(msg: MensagemRecebida) -> str:
    # import tardio: o agente (LangGraph) só carrega quando a primeira mensagem chega
    from agent.core import responder

    return await responder(msg)


async def _lembretes_padrao(itens: list[CondutorLembrete], cliente: ClienteWhatsApp) -> None:
    from agent.core import obter_agente

    await processar_lembretes(itens, cliente, obter_agente)


async def _notificacoes_padrao(
    itens: list[ItemNotificacao], cliente: ClienteWhatsApp, registro: RegistroNotificacoes
) -> None:
    from agent.core import obter_agente

    await processar_notificacoes(itens, cliente, registro, obter_agente)


async def _resumos_padrao(
    itens: list[ItemResumo], cliente: ClienteWhatsApp, registro: RegistroNotificacoes
) -> None:
    from agent.core import obter_agente

    await processar_resumos(itens, cliente, registro, obter_agente)


def _hoje_mt() -> str:
    from agent.core.contexto import FUSO_MT

    return datetime.now(FUSO_MT).date().isoformat()


def criar_app(
    *,
    settings: Settings | None = None,
    cliente: ClienteWhatsApp | None = None,
    responder: Responder | None = None,
    dedupe: CacheDedupe | None = None,
    lembretes: ProcessarLembretes | None = None,
    notificacoes: ProcessarNotificacoes | None = None,
    registro: RegistroNotificacoes | None = None,
    resumos: ProcessarResumos | None = None,
    hoje: Callable[[], str] = _hoje_mt,
    chat: ObterServico | None = None,
    transcrever: Transcrever | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    evolution = cliente or EvolutionClient.from_settings(settings)
    responder = responder or _responder_padrao
    # mensagens de voz viram texto antes do agente (None sem OPENROUTER_API_KEY)
    transcrever = transcrever or criar_transcritor(settings)
    dedupe = dedupe or CacheDedupe()
    lembretes = lembretes or _lembretes_padrao
    notificacoes = notificacoes or _notificacoes_padrao
    resumos = resumos or _resumos_padrao
    # idempotência do C1; sem injeção, criado no primeiro pedido (Postgres ou memória)
    registros: list[RegistroNotificacoes] = [registro] if registro else []
    trava_registro = asyncio.Lock()
    # um lembrete por número por dia: o comando rodado de novo no mesmo dia não repete
    dedupe_lembretes = CacheDedupe(ttl_s=2 * DIA_S)
    aceitos = settings.numeros_aceitos  # None = todos (produção sem allowlist)

    def aceita(numero: str) -> bool:
        return aceitos is None or (bool(aceitos) and numero_permitido(numero, aceitos))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        if registros and registro is None:
            await registros[0].fechar()
        if isinstance(evolution, EvolutionClient):
            await evolution.fechar()
        padroes = (
            responder is _responder_padrao,
            lembretes is _lembretes_padrao,
            notificacoes is _notificacoes_padrao,
            resumos is _resumos_padrao,
        )
        if any(padroes):
            from agent.core import encerrar

            await encerrar()  # fecha o pool do Postgres do checkpointer

    app = FastAPI(title="Agente WhatsApp da frota", lifespan=lifespan)
    # chat web (#105): POST /chat e GET /chat/conversas/{id}, só para a apps/api
    app.include_router(criar_rotas(settings, chat or obter_servico_padrao(settings)))

    def conferir_token(request: Request) -> None:
        if not settings.webhook_token:
            return
        recebido = request.headers.get("x-webhook-token") or request.query_params.get("token")
        if not recebido or not hmac.compare_digest(recebido, settings.webhook_token):
            raise HTTPException(status_code=401, detail="token invalido")

    def conferir_token_lembrete(request: Request) -> None:
        # dependência: roda antes da validação do corpo (401/503 antes de 422)
        if not settings.lembrete_token:
            raise HTTPException(status_code=503, detail="lembretes desligados")
        recebido = request.headers.get("x-lembrete-token")
        if not recebido or not hmac.compare_digest(recebido, settings.lembrete_token):
            raise HTTPException(status_code=401, detail="token invalido")

    def conferir_token_notificacao(request: Request) -> None:
        # dependência: roda antes da validação do corpo (401/503 antes de 422)
        if not settings.notificacao_token:
            raise HTTPException(status_code=503, detail="notificacoes desligadas")
        recebido = request.headers.get("x-notificacao-token")
        if not recebido or not hmac.compare_digest(recebido, settings.notificacao_token):
            raise HTTPException(status_code=401, detail="token invalido")

    async def obter_registro() -> RegistroNotificacoes:
        async with trava_registro:
            if not registros:
                registros.append(await criar_registro(settings))
        return registros[0]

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
            tarefas.add_task(processar, ev, evolution, responder, transcrever)
            aceitas += 1
        return {"aceitas": aceitas, "ignoradas": ignoradas}

    @app.post(
        "/lembretes/checklist",
        status_code=202,
        dependencies=[Depends(conferir_token_lembrete)],
    )
    async def lembretes_checklist(
        pedido: PedidoLembretes, tarefas: BackgroundTasks
    ) -> dict[str, int]:
        dia = hoje()
        lote: list[CondutorLembrete] = []
        for item in pedido.condutores:
            if not aceita(item.telefone):
                continue
            if dedupe_lembretes.ja_visto(f"lembrete:{item.telefone}:{dia}"):
                continue
            lote.append(item)
        if lote:
            tarefas.add_task(lembretes, lote, evolution)
        ignorados = len(pedido.condutores) - len(lote)
        log.info("lembretes aceitos=%s ignorados=%s", len(lote), ignorados)
        return {"aceitos": len(lote), "ignorados": ignorados}

    @app.post("/notificacoes", dependencies=[Depends(conferir_token_notificacao)])
    async def notificacoes_c1(
        pedido: PedidoNotificacoes, tarefas: BackgroundTasks
    ) -> dict[str, int]:
        reg = await obter_registro()
        lote: list[ItemNotificacao] = []
        vistos: set[str] = set()
        for item in pedido.itens:
            if item.id_evento in vistos or not aceita(item.telefone):
                continue
            vistos.add(item.id_evento)
            if await reg.reservar(item.id_evento, item.tipo):
                lote.append(item)
        if lote:
            tarefas.add_task(notificacoes, lote, evolution, reg)
        ignorados = len(pedido.itens) - len(lote)
        log.info("avisos aceitos=%s ignorados=%s", len(lote), ignorados)
        return {"aceitos": len(lote), "ignorados": ignorados}

    @app.post("/resumos", dependencies=[Depends(conferir_token_notificacao)])
    async def resumos_agendados(pedido: PedidoResumos, tarefas: BackgroundTasks) -> dict[str, int]:
        # #104: mesmo token e mesmo registro de idempotência do C1
        reg = await obter_registro()
        lote: list[ItemResumo] = []
        vistos: set[str] = set()
        for item in pedido.itens:
            if item.id_evento in vistos or not aceita(item.telefone):
                continue
            vistos.add(item.id_evento)
            if await reg.reservar(item.id_evento, item.tipo):
                lote.append(item)
        if lote:
            tarefas.add_task(resumos, lote, evolution, reg)
        ignorados = len(pedido.itens) - len(lote)
        log.info("resumos aceitos=%s ignorados=%s", len(lote), ignorados)
        return {"aceitos": len(lote), "ignorados": ignorados}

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
