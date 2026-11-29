"""Converte o webhook `messages.upsert` da Evolution API v2 em `MensagemRecebida`.

Ignora: mensagens nossas (`fromMe`), grupos, status/broadcast/canais, eventos que não são
mensagem e tipos sem conteúdo útil (reação, protocolo...).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from agent.contrato import MensagemRecebida, Midia

SUFIXOS_IGNORADOS = ("@g.us", "@broadcast", "@newsletter")
# mensagens que só embrulham outra
EMBRULHOS = (
    "ephemeralMessage",
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
    "documentWithCaptionMessage",
    "editedMessage",
)
TIPOS_MIDIA = {
    "imageMessage": "imagem",
    "audioMessage": "audio",
    "documentMessage": "documento",
    "videoMessage": "video",
    "stickerMessage": "figurinha",  # não é baixada: só avisa que não vale como foto
}


@dataclass(frozen=True)
class MensagemEvolution:
    """Mensagem já convertida + o `data` bruto (necessário para baixar a mídia)."""

    msg: MensagemRecebida
    bruto: dict[str, Any]


def nome_evento(payload: dict[str, Any]) -> str:
    return str(payload.get("event") or "").lower().replace("_", ".")


def _digitos(jid: str | None) -> str | None:
    if not jid or not isinstance(jid, str):
        return None
    usuario = jid.split("@", 1)[0].split(":", 1)[0]
    digitos = "".join(c for c in usuario if c.isdigit())
    return digitos or None


def extrair_numero(key: dict[str, Any], data: dict[str, Any] | None = None) -> str | None:
    """Número só com dígitos. No endereçamento `@lid` usa `remoteJidAlt`/`senderPn`."""
    remote = str(key.get("remoteJid") or "")
    if remote.endswith("@lid"):
        for alt in (key.get("remoteJidAlt"), key.get("senderPn"), (data or {}).get("senderPn")):
            if alt and "@lid" not in str(alt):
                return _digitos(alt)
        return None
    return _digitos(remote)


def _desembrulhar(message: dict[str, Any]) -> dict[str, Any]:
    for _ in range(3):
        for chave in EMBRULHOS:
            interno = message.get(chave)
            if isinstance(interno, dict) and isinstance(interno.get("message"), dict):
                message = interno["message"]
                break
        else:
            return message
    return message


def duracao_audio(bruto: dict[str, Any]) -> int | None:
    """Segundos do `audioMessage` (o WhatsApp informa antes de baixar); None se não veio."""
    message = bruto.get("message")
    audio = _desembrulhar(message).get("audioMessage") if isinstance(message, dict) else None
    segundos = audio.get("seconds") if isinstance(audio, dict) else None
    return segundos if isinstance(segundos, int) and not isinstance(segundos, bool) else None


def _timestamp(valor: Any) -> datetime:
    if isinstance(valor, dict):  # Long do protobuf: {"low": ..., "high": ...}
        valor = valor.get("low")
    try:
        segundos = int(valor)
    except (TypeError, ValueError):
        return datetime.now(UTC)
    return datetime.fromtimestamp(segundos, UTC)


def _conteudo(message: dict[str, Any]) -> tuple[str, Midia | None] | None:
    if isinstance(message.get("conversation"), str):
        return message["conversation"], None
    ext = message.get("extendedTextMessage")
    if isinstance(ext, dict) and ext.get("text"):
        return str(ext["text"]), None
    for chave, tipo in TIPOS_MIDIA.items():
        m = message.get(chave)
        if isinstance(m, dict):
            legenda = m.get("caption") or None
            midia = Midia(
                tipo=tipo,  # type: ignore[arg-type]
                mimetype=m.get("mimetype"),
                legenda=legenda,
                base64=message.get("base64") or None,  # webhook com base64 ligado
            )
            return legenda or "", midia
    loc = message.get("locationMessage") or message.get("liveLocationMessage")
    if isinstance(loc, dict):
        texto = " - ".join(str(x) for x in (loc.get("name"), loc.get("address")) if x)
        midia = Midia(
            tipo="localizacao",
            latitude=loc.get("degreesLatitude"),
            longitude=loc.get("degreesLongitude"),
            legenda=texto or None,
        )
        return texto, midia
    return None


def converter_item(data: dict[str, Any]) -> MensagemEvolution | None:
    key = data.get("key")
    message = data.get("message")
    if not isinstance(key, dict) or not isinstance(message, dict):
        return None
    if key.get("fromMe"):
        return None
    remote = str(key.get("remoteJid") or "")
    if not remote or remote.startswith("status@") or remote.endswith(SUFIXOS_IGNORADOS):
        return None
    numero = extrair_numero(key, data)
    id_mensagem = key.get("id")
    if not numero or not id_mensagem:
        return None
    conteudo = _conteudo(_desembrulhar(message))
    if conteudo is None:
        return None
    texto, midia = conteudo
    msg = MensagemRecebida(
        numero=numero,
        nome=data.get("pushName") or None,
        texto=texto,
        id_mensagem=str(id_mensagem),
        recebida_em=_timestamp(data.get("messageTimestamp")),
        midia=midia,
    )
    return MensagemEvolution(msg=msg, bruto=data)


def parse_webhook(payload: Any) -> list[MensagemEvolution]:
    """Todas as mensagens úteis do payload (lista vazia se nada for para o agente)."""
    if not isinstance(payload, dict) or nome_evento(payload) != "messages.upsert":
        return []
    data = payload.get("data")
    itens = data if isinstance(data, list) else [data]
    if isinstance(data, dict) and isinstance(data.get("messages"), list):
        itens = data["messages"]
    return [m for item in itens if isinstance(item, dict) and (m := converter_item(item))]


def variantes_numero(numero: str) -> set[str]:
    """Celular BR com e sem o nono dígito (o WhatsApp às vezes manda sem)."""
    variantes = {numero}
    if numero.startswith("55"):
        if len(numero) == 13 and numero[4] == "9":
            variantes.add(numero[:4] + numero[5:])
        elif len(numero) == 12 and numero[4] in "6789":
            variantes.add(numero[:4] + "9" + numero[4:])
    return variantes


def numero_permitido(numero: str, permitidos: set[str]) -> bool:
    """Lista vazia aceita todos (só em dev)."""
    if not permitidos:
        return True
    return bool(variantes_numero(numero) & {v for p in permitidos for v in variantes_numero(p)})
