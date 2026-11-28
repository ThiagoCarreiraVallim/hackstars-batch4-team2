"""Lembrete do checklist semanal: POST /lembretes/checklist (chamado pelo comando diário da
API Node, `pnpm lembretes:checklist`).

Para cada condutor do pedido: o agente redige o texto com a LLM, o texto vai pelo WhatsApp e
entra no histórico do número. LGPD: o log leva só a posição no lote, a etapa e o tipo do erro.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from datetime import date
from typing import TYPE_CHECKING

from pydantic import AwareDatetime, BaseModel, Field, field_validator

from agent.backend.modelos import PLACA_REGEX, normalizar_placa
from agent.whatsapp.processamento import ClienteWhatsApp, dividir_texto

if TYPE_CHECKING:
    from agent.core import Agente

log = logging.getLogger(__name__)


class CondutorLembrete(BaseModel):
    telefone: str = Field(pattern=r"^\d{10,15}$", description="DDI+DDD+número, só dígitos")
    placa: str
    ultimo_checklist_em: AwareDatetime | None = None

    @field_validator("placa")
    @classmethod
    def _placa(cls, v: str) -> str:
        v = normalizar_placa(v)
        if not PLACA_REGEX.match(v):
            raise ValueError("placa inválida")
        return v


class PedidoLembretes(BaseModel):
    semana_inicio: date
    condutores: list[CondutorLembrete] = Field(max_length=1000)


ProcessarLembretes = Callable[[list[CondutorLembrete], ClienteWhatsApp], Awaitable[None]]


async def enviar_lembrete(item: CondutorLembrete, agente: Agente, cliente: ClienteWhatsApp) -> bool:
    """False = número sem cadastro ativo (nada enviado). Erros sobem para quem chamou."""
    pessoa = await agente.backend.pessoa_por_telefone(item.telefone)
    if pessoa is None or not pessoa.ativo:
        return False
    texto = await agente.cobrar_checklist(pessoa, item.placa, item.ultimo_checklist_em)
    for parte in dividir_texto(texto):
        await cliente.enviar_texto(item.telefone, parte)
    await agente.registrar_lembrete(pessoa.telefone, texto)
    return True


async def processar_lembretes(
    itens: list[CondutorLembrete],
    cliente: ClienteWhatsApp,
    obter_agente: Callable[[], Awaitable[Agente]],
) -> None:
    """Roda em background. Nunca levanta exceção: falha em um item não para o lote."""
    try:
        agente = await obter_agente()
    except Exception as exc:
        log.error("lembretes sem agente erro=%s", type(exc).__name__)
        return
    enviados = 0
    for posicao, item in enumerate(itens):
        try:
            if await enviar_lembrete(item, agente, cliente):
                enviados += 1
            else:
                log.info("lembrete sem cadastro item=%s", posicao)
        except Exception as exc:
            log.error("lembrete falhou item=%s erro=%s", posicao, type(exc).__name__)
    log.info("lembretes enviados=%s total=%s", enviados, len(itens))
