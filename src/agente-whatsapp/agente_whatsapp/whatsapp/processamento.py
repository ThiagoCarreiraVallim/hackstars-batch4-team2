"""Fluxo de uma mensagem: digitando → mídia → agente → resposta (em partes)."""

from __future__ import annotations

import logging
import time
from collections import OrderedDict
from collections.abc import Callable
from typing import Any, Protocol

from agente_whatsapp.contrato import MensagemRecebida, Responder
from agente_whatsapp.whatsapp.webhook import MensagemEvolution

log = logging.getLogger(__name__)

LIMITE_PARTE = 3500
DESCULPA = (
    "Desculpe, tive um problema para processar sua mensagem agora. Tente de novo em alguns minutos."
)
MIDIAS_BAIXAVEIS = {"imagem", "audio", "documento", "video"}


class ClienteWhatsApp(Protocol):
    async def enviar_texto(self, numero: str, texto: str) -> Any: ...
    async def enviar_presenca(self, numero: str) -> Any: ...
    async def baixar_midia_base64(self, mensagem: dict[str, Any]) -> dict[str, Any]: ...


class CacheDedupe:
    """IDs já vistos, com TTL e tamanho máximo (memória do processo)."""

    def __init__(
        self,
        ttl_s: float = 600,
        maximo: int = 5000,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self.ttl_s = ttl_s
        self.maximo = maximo
        self._relogio = relogio
        self._vistos: OrderedDict[str, float] = OrderedDict()

    def ja_visto(self, chave: str) -> bool:
        """True se `chave` já passou dentro do TTL; senão registra e devolve False."""
        agora = self._relogio()
        while self._vistos:
            antiga, quando = next(iter(self._vistos.items()))
            if agora - quando < self.ttl_s and len(self._vistos) < self.maximo:
                break
            del self._vistos[antiga]
        if chave in self._vistos:
            return True
        self._vistos[chave] = agora
        return False


def dividir_texto(texto: str, limite: int = LIMITE_PARTE) -> list[str]:
    """Quebra em partes de até `limite`, preferindo parágrafo, linha e espaço."""
    texto = texto.strip()
    partes: list[str] = []
    while len(texto) > limite:
        corte = -1
        for sep in ("\n\n", "\n", " "):
            corte = texto.rfind(sep, 0, limite + 1)
            if corte > 0:
                break
        if corte <= 0:
            corte = limite
        partes.append(texto[:corte].rstrip())
        texto = texto[corte:].lstrip()
    if texto:
        partes.append(texto)
    return partes


async def _com_midia(cliente: ClienteWhatsApp, ev: MensagemEvolution) -> MensagemRecebida:
    msg = ev.msg
    if not msg.midia or msg.midia.tipo not in MIDIAS_BAIXAVEIS or msg.midia.base64:
        return msg
    dados = await cliente.baixar_midia_base64(
        {"key": ev.bruto["key"], "message": ev.bruto["message"]}
    )
    midia = msg.midia.model_copy(
        update={
            "base64": dados.get("base64"),
            "mimetype": msg.midia.mimetype or dados.get("mimetype"),
        }
    )
    return msg.model_copy(update={"midia": midia})


async def processar(ev: MensagemEvolution, cliente: ClienteWhatsApp, responder: Responder) -> None:
    """Nunca levanta exceção: em erro, loga (sem dados pessoais) e manda a desculpa."""
    numero, id_msg = ev.msg.numero, ev.msg.id_mensagem
    try:
        await cliente.enviar_presenca(numero)
    except Exception as exc:  # presença é cosmética: segue o fluxo
        log.warning("presenca falhou id=%s erro=%s", id_msg, type(exc).__name__)
    etapa = "midia"
    try:
        msg = await _com_midia(cliente, ev)
        etapa = "agente"
        resposta = await responder(msg)
        etapa = "envio"
        for parte in dividir_texto(resposta or ""):
            await cliente.enviar_texto(numero, parte)
        log.info("mensagem respondida id=%s", id_msg)
    except Exception as exc:
        log.error("falha id=%s etapa=%s erro=%s", id_msg, etapa, type(exc).__name__)
        try:
            await cliente.enviar_texto(numero, DESCULPA)
        except Exception as exc2:
            log.error("desculpa nao enviada id=%s erro=%s", id_msg, type(exc2).__name__)
