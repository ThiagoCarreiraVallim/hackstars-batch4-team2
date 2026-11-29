"""Rotas do chat web (#105), só para a apps/api: o navegador fala com a API, nunca daqui.

- `POST /chat`: um turno em SSE (contrato em `analitico/eventos.py`). Corpo
  `{ conversa_id?, mensagem?, retomada?: { aprovado } }`, com mensagem ou retomada.
- `GET /chat/conversas/{conversa_id}`: o histórico guardado no checkpointer.

Duas credenciais: `x-chat-token` (= `CHAT_TOKEN`, prova que quem chama é a API; vazio = rotas
desligadas, 503) e `Authorization: Bearer <token delegado>` (em nome de quem; vai ao `/mcp`
e decide a thread). Erro antes do stream sai com status: 401 token, 409 retomada sem
confirmação pendente, 422 corpo, 502 API fora, 503 desligado.

O grafo (LangGraph) só carrega no primeiro pedido, como no webhook.
"""

from __future__ import annotations

import asyncio
import hmac
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator

from agent.config import Settings

if TYPE_CHECKING:
    from agent.analitico.api import ApiDelegada, PerfilDelegado
    from agent.analitico.web import ChatWeb

MAX_MENSAGEM = 2000
CABECALHOS_SSE = {
    # sem isto, um proxy que bufferiza entrega a resposta inteira de uma vez
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
    "Connection": "keep-alive",
}


class StreamCancelavel(StreamingResponse):
    """Sempre escuta o `http.disconnect`: o Starlette só escuta antes do ASGI 2.4 e, depois,
    só percebe o cliente que saiu na próxima escrita. Aqui o cliente que fecha o stream cancela
    o gerador na hora, e o run do grafo para mesmo no meio de uma consulta demorada.

    Cancelamento do asyncio (uma vez só), não o cancel scope do anyio: o anyio repete o
    cancelamento a cada `await` da limpeza, e o LangGraph não conseguia cancelar a ferramenta
    que estava rodando (ela seguia órfã)."""

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        transmissao = asyncio.ensure_future(self.stream_response(send))
        escuta = asyncio.ensure_future(self.listen_for_disconnect(receive))
        try:
            await asyncio.wait({transmissao, escuta}, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for tarefa in (transmissao, escuta):
                tarefa.cancel()
            await asyncio.gather(transmissao, escuta, return_exceptions=True)
        if transmissao.cancelled():
            return
        erro = transmissao.exception()
        if erro is not None and not isinstance(erro, OSError):  # OSError = cliente saiu
            raise erro


class Retomada(BaseModel):
    model_config = ConfigDict(extra="forbid")
    aprovado: bool


class PedidoChat(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    conversa_id: UUID | None = None
    mensagem: str | None = Field(default=None, min_length=1, max_length=MAX_MENSAGEM)
    retomada: Retomada | None = None

    @model_validator(mode="after")
    def _um_dos_dois(self) -> PedidoChat:
        if (self.mensagem is None) == (self.retomada is None):
            raise ValueError("envie mensagem ou retomada (um dos dois)")
        if self.retomada is not None and self.conversa_id is None:
            raise ValueError("retomada precisa de conversa_id")
        return self


@dataclass(frozen=True)
class ServicoChat:
    chat: ChatWeb
    # token delegado → ApiDelegada (o token fica só dentro dela)
    fabrica_api: Callable[[str], ApiDelegada]


ObterServico = Callable[[], Awaitable[ServicoChat | None]]


async def _fechar(api: Any) -> None:
    fechar = getattr(api, "aclose", None)
    if fechar is not None:
        await fechar()


def _bearer(authorization: str | None) -> str:
    esquema, _, token = (authorization or "").partition(" ")
    if esquema.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="envie Authorization: Bearer <token delegado>")
    return token.strip()


async def _identificar(api: ApiDelegada) -> PerfilDelegado:
    from agent.analitico.web import IdentidadeIndisponivel, SemIdentidade, perfil_da_sessao

    try:
        return await perfil_da_sessao(api)
    except SemIdentidade as exc:
        raise HTTPException(status_code=401, detail="token delegado invalido") from exc
    except IdentidadeIndisponivel as exc:
        raise HTTPException(status_code=502, detail="api indisponivel") from exc


def criar_rotas(settings: Settings, obter: ObterServico) -> APIRouter:
    router = APIRouter()

    def conferir_token_chat(request: Request) -> None:
        # dependência: roda antes da validação do corpo (401/503 antes de 422)
        if not settings.chat_token:
            raise HTTPException(status_code=503, detail="chat web desligado")
        recebido = request.headers.get("x-chat-token")
        if not recebido or not hmac.compare_digest(recebido, settings.chat_token):
            raise HTTPException(status_code=401, detail="token invalido")

    async def servico() -> ServicoChat:
        s = await obter()
        if s is None:
            raise HTTPException(status_code=503, detail="grafo analitico indisponivel")
        return s

    @router.post("/chat", response_model=None, dependencies=[Depends(conferir_token_chat)])
    async def chat(
        pedido: PedidoChat, authorization: str | None = Header(default=None)
    ) -> StreamingResponse:
        from agent.analitico.web import SemConfirmacaoPendente

        token = _bearer(authorization)
        s = await servico()
        api = s.fabrica_api(token)
        conversa_id = str(pedido.conversa_id or uuid.uuid4())
        try:
            perfil = await _identificar(api)
            entradas = await s.chat.entradas(
                perfil.id,
                conversa_id,
                pedido.mensagem,
                pedido.retomada.aprovado if pedido.retomada else None,
            )
        except SemConfirmacaoPendente as exc:
            await _fechar(api)
            raise HTTPException(status_code=409, detail="nenhuma confirmacao pendente") from exc
        except BaseException:
            await _fechar(api)
            raise

        async def fluxo() -> AsyncIterator[str]:
            try:
                async for quadro in s.chat.stream(
                    api=api, perfil=perfil, conversa_id=conversa_id, entradas=entradas
                ):
                    yield quadro
            finally:
                # `finally`: o cliente que fecha o stream fecha o gerador no meio do laço
                await _fechar(api)

        return StreamCancelavel(fluxo(), media_type="text/event-stream", headers=CABECALHOS_SSE)

    @router.get("/chat/conversas/{conversa_id}", dependencies=[Depends(conferir_token_chat)])
    async def historico(
        conversa_id: UUID, authorization: str | None = Header(default=None)
    ) -> dict[str, Any]:
        token = _bearer(authorization)
        s = await servico()
        api = s.fabrica_api(token)
        try:
            perfil = await _identificar(api)
            return await s.chat.historico(perfil.id, str(conversa_id))
        finally:
            await _fechar(api)

    return router


def obter_servico_padrao(settings: Settings) -> ObterServico:
    """O chat web sobre o modelo e o checkpointer do agente (o mesmo Postgres do WhatsApp).
    Sem a API real (`BACKEND_MODO=api`), None = 503."""
    cache: list[ServicoChat] = []

    async def obter() -> ServicoChat | None:
        from agent import analitico
        from agent.core import obter_agente

        if not analitico.disponivel(settings):
            return None
        if not cache:
            agente = await obter_agente()
            if not cache:  # outro pedido pode ter montado enquanto este esperava
                cache.append(analitico.criar_chat_web(settings, agente.modelo, agente.checkpointer))
        return cache[0]

    return obter
