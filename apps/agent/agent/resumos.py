"""Resumos agendados pelo WhatsApp: POST /resumos (#104), chamado pelo tick da API com o token
das notificações (C1).

O app valida o pedido, reserva cada `id_evento` (o mesmo resumo nunca sai duas vezes) e
responde 200; o resto roda em background: confere de novo a identidade e o consentimento
(#100), roda o grafo analítico pela pessoa (token delegado, mesmo escopo de uma pergunta dela),
envia pela Evolution e audita em `agente.pergunta` (as ferramentas usadas; tamanho 0, porque
a pessoa não perguntou).
LGPD: o log leva só a posição no lote, o tipo e a classe do erro.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING, Protocol

from pydantic import BaseModel, Field, field_validator

from agent.analitico.resumos import Intervalo, TipoResumo
from agent.backend.modelos import PerguntaAgente
from agent.core.gestores import RespostaUsuario
from agent.notificacoes_registro import RegistroNotificacoes
from agent.whatsapp.processamento import ClienteWhatsApp, dividir_texto

if TYPE_CHECKING:
    from agent.analitico.atendimento import PedidoResumo
    from agent.core import Agente

log = logging.getLogger(__name__)


class ItemResumo(BaseModel):
    # a API monta `resumo:<tipo>:<usuario_id>:<AAAA-MM-DD>`
    id_evento: str = Field(min_length=1, max_length=200, pattern=r"^[A-Za-z0-9:_\-.]+$")
    tipo: TipoResumo
    usuario_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_\-]+$")
    telefone: str = Field(pattern=r"^\+?\d{10,15}$", description="E.164")
    periodo: Intervalo
    anterior: Intervalo | None = None

    @field_validator("telefone")
    @classmethod
    def _so_digitos(cls, v: str) -> str:
        return v.lstrip("+")


class PedidoResumos(BaseModel):
    itens: list[ItemResumo] = Field(min_length=1, max_length=1000)


ProcessarResumos = Callable[
    [list[ItemResumo], ClienteWhatsApp, RegistroNotificacoes], Awaitable[None]
]


class Resumidor(Protocol):
    async def __call__(self, usuario_id: str, pedido: PedidoResumo) -> RespostaUsuario | None: ...


def resumidor_de(agente: Agente) -> Resumidor | None:
    """O `resumir` do grafo analítico; None no mock (sem `/mcp`, sem resumo)."""
    return getattr(agente.gestores.responder_usuario, "resumir", None)


async def _pode_receber(item: ItemResumo, agente: Agente) -> str:
    """'' = pode; senão o motivo (para o log, sem dado pessoal)."""
    ident = await agente.backend.identidade(item.telefone)
    if ident.tipo != "usuario" or ident.usuario_id != item.usuario_id:
        return "outra_pessoa"
    if not ident.consentimento:
        return "sem_consentimento"
    return ""


async def processar_resumos(
    itens: list[ItemResumo],
    cliente: ClienteWhatsApp,
    registro: RegistroNotificacoes,
    obter_agente: Callable[[], Awaitable[Agente]],
) -> None:
    """Roda em background. Nunca levanta exceção: falha num item não para o lote. Falha antes
    do envio libera a reserva; resumo que não vale para a pessoa fica reservado."""
    from agent.analitico.atendimento import PedidoResumo

    try:
        agente = await obter_agente()
    except Exception as exc:
        log.error("resumos sem agente erro=%s", type(exc).__name__)
        agente = None
    resumir = resumidor_de(agente) if agente is not None else None
    if agente is None or resumir is None:
        if agente is not None:
            log.warning("resumos sem grafo analitico (BACKEND_MODO=api) total=%s", len(itens))
        for item in itens:
            await _liberar(registro, item)
        return
    enviados = 0
    for posicao, item in enumerate(itens):
        try:
            motivo = await _pode_receber(item, agente)
            if motivo:
                log.info("resumo ignorado item=%s tipo=%s motivo=%s", posicao, item.tipo, motivo)
                continue
            pedido = PedidoResumo(
                id_evento=item.id_evento,
                tipo=item.tipo,
                periodo=item.periodo,
                anterior=item.anterior,
                telefone=item.telefone,
            )
            resposta = await resumir(item.usuario_id, pedido)
            if resposta is None:
                await _liberar(registro, item)
                continue
            for parte in dividir_texto(resposta.texto):
                await cliente.enviar_texto(item.telefone, parte)
        except Exception as exc:
            log.error(
                "resumo falhou item=%s tipo=%s erro=%s", posicao, item.tipo, type(exc).__name__
            )
            await _liberar(registro, item)
            continue
        enviados += 1
        await _registrar(registro, agente, item, resposta, posicao)
    log.info("resumos enviados=%s total=%s", enviados, len(itens))


async def _registrar(
    registro: RegistroNotificacoes,
    agente: Agente,
    item: ItemResumo,
    resposta: RespostaUsuario,
    posicao: int,
) -> None:
    try:
        await registro.marcar_enviada(item.id_evento)
        await agente.backend.registrar_pergunta(
            PerguntaAgente(
                usuario_id=item.usuario_id,
                tamanho=0,  # não houve pergunta da pessoa: o resumo é agendado
                ferramentas=resposta.ferramentas,
            )
        )
    except Exception as exc:
        log.error(
            "resumo sem registro item=%s tipo=%s erro=%s", posicao, item.tipo, type(exc).__name__
        )


async def _liberar(registro: RegistroNotificacoes, item: ItemResumo) -> None:
    try:
        await registro.liberar(item.id_evento)
    except Exception as exc:
        log.error("resumo sem liberar tipo=%s erro=%s", item.tipo, type(exc).__name__)
