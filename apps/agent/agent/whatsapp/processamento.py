"""Fluxo de uma mensagem: digitando → mídia → agente → resposta (em balões, com
"digitando..." proporcional ao tamanho de cada um, como uma pessoa)."""

from __future__ import annotations

import logging
import re
import time
from collections import OrderedDict
from collections.abc import Callable
from typing import Any, Protocol

from agent.contrato import MensagemRecebida, Responder
from agent.whatsapp.transcricao import Transcrever
from agent.whatsapp.webhook import MensagemEvolution, duracao_audio

log = logging.getLogger(__name__)

LIMITE_PARTE = 3500
MAX_BALOES = 3
DESCULPA = (
    "Desculpe, tive uma instabilidade para responder agora. Pode enviar de novo em alguns minutos?"
)

MIDIAS_BAIXAVEIS = {"imagem", "audio", "documento", "video"}

# mensagens de voz: até 2 min (o WhatsApp informa a duração) e 5 MB depois de baixar
MAX_AUDIO_S = 120
MAX_AUDIO_BYTES = 5 * 1024 * 1024
# transcrição até esse tamanho volta no início da resposta, para a pessoa conferir
MAX_ECO = 120
MSG_AUDIO_LONGO = (
    "Seu áudio passou de 2 minutos e não consigo ouvir áudios tão longos. "
    "Pode mandar um áudio mais curto ou escrever a mensagem?"
)
MSG_AUDIO_FALHOU = "Não consegui entender o áudio. Pode repetir ou escrever a mensagem?"


class ClienteWhatsApp(Protocol):
    async def enviar_texto(self, numero: str, texto: str, delay_ms: int = 0) -> Any: ...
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


def baloes(texto: str, maximo: int = MAX_BALOES) -> list[str]:
    """Blocos separados por linha em branco viram balões (no máx. `maximo`; o excesso
    junta no último). Balão grande demais ainda é quebrado em partes de LIMITE_PARTE."""
    blocos = [b.strip() for b in re.split(r"\n\s*\n", texto.strip()) if b.strip()]
    if len(blocos) > maximo:
        blocos = [*blocos[: maximo - 1], "\n\n".join(blocos[maximo - 1 :])]
    return [parte for b in blocos for parte in dividir_texto(b)]


def tempo_digitando(texto: str, primeiro: bool = False) -> int:
    """ms de "digitando...": ~30 ms por caractere, entre 0,8 s e 3,5 s. O 1º balão espera
    menos porque o agente já levou um tempo pensando."""
    ms = min(3500, max(800, 30 * len(texto)))
    return min(ms, 1200) if primeiro else ms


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


def _audio_longo(ev: MensagemEvolution) -> bool:
    segundos = duracao_audio(ev.bruto)
    return segundos is not None and segundos > MAX_AUDIO_S


async def _transcrito(
    msg: MensagemRecebida, transcrever: Transcrever
) -> tuple[MensagemRecebida | None, str]:
    """Áudio → mensagem de texto, como se a pessoa tivesse digitado. O áudio sai da mensagem
    e não chega ao agente nem ao checkpoint. Sem mensagem = responder com o aviso devolvido."""
    midia = msg.midia
    if midia is None or not midia.base64:
        return None, MSG_AUDIO_FALHOU
    if len(midia.base64) * 3 // 4 > MAX_AUDIO_BYTES:
        return None, MSG_AUDIO_LONGO
    try:
        texto = (await transcrever(midia.base64, midia.mimetype)).strip()
    except Exception as exc:
        log.warning("transcricao falhou id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
        return None, MSG_AUDIO_FALHOU
    if not texto:
        return None, MSG_AUDIO_FALHOU
    # LGPD: só o tamanho vai para o log
    log.info("audio transcrito id=%s caracteres=%s", msg.id_mensagem, len(texto))
    return msg.model_copy(update={"texto": texto, "midia": None}), texto


def com_eco(transcricao: str, resposta: str) -> str:
    """Transcrição curta volta numa linha antes da resposta, no mesmo balão."""
    if not resposta.strip() or len(transcricao) > MAX_ECO:
        return resposta
    return f"🎤 Entendi: “{transcricao}”\n{resposta}"


async def processar(
    ev: MensagemEvolution,
    cliente: ClienteWhatsApp,
    responder: Responder,
    transcrever: Transcrever | None = None,
) -> None:
    """Nunca levanta exceção: em erro, loga (sem dados pessoais) e manda a desculpa.
    Com `transcrever`, a mensagem de voz vira texto antes de chegar ao agente."""
    numero, id_msg = ev.msg.numero, ev.msg.id_mensagem
    try:
        await cliente.enviar_presenca(numero)
    except Exception as exc:  # presença é cosmética: segue o fluxo
        log.warning("presenca falhou id=%s erro=%s", id_msg, type(exc).__name__)
    midia = ev.msg.midia
    audio = transcrever is not None and midia is not None and midia.tipo == "audio"
    etapa = "midia"
    try:
        if audio and _audio_longo(ev):
            etapa = "envio"
            await cliente.enviar_texto(numero, MSG_AUDIO_LONGO)
            return
        msg = await _com_midia(cliente, ev)
        transcricao = ""
        if transcrever is not None and audio:
            etapa = "transcricao"
            transcrita, transcricao = await _transcrito(msg, transcrever)
            if transcrita is None:
                etapa = "envio"
                await cliente.enviar_texto(numero, transcricao)
                return
            msg = transcrita
        etapa = "agente"
        resposta = await responder(msg)
        if transcricao:
            resposta = com_eco(transcricao, resposta or "")
        etapa = "envio"
        for i, parte in enumerate(baloes(resposta or "")):
            await cliente.enviar_texto(numero, parte, delay_ms=tempo_digitando(parte, i == 0))
        log.info("mensagem respondida id=%s", id_msg)
    except Exception as exc:
        log.error("falha id=%s etapa=%s erro=%s", id_msg, etapa, type(exc).__name__)
        try:
            await cliente.enviar_texto(numero, DESCULPA)
        except Exception as exc2:
            log.error("desculpa nao enviada id=%s erro=%s", id_msg, type(exc2).__name__)
