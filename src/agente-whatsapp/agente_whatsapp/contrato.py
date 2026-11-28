"""Contrato entre a integração do WhatsApp (whatsapp/) e o agente (agente/).

whatsapp/ converte o webhook da Evolution API em `MensagemRecebida`, chama
`agente.responder(msg)` e envia o texto devolvido. Nenhum dos dois lados importa
detalhes internos do outro: só este módulo.
"""

from datetime import datetime
from typing import Literal, Protocol

from pydantic import BaseModel, Field


class Midia(BaseModel):
    tipo: Literal["imagem", "audio", "documento", "video", "localizacao"]
    mimetype: str | None = None
    base64: str | None = None  # preenchido quando a integração baixa a mídia
    legenda: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class MensagemRecebida(BaseModel):
    numero: str = Field(description="DDI+DDD+número, só dígitos (ex. 5566999990000)")
    nome: str | None = None  # pushName do WhatsApp
    texto: str = ""
    id_mensagem: str
    recebida_em: datetime
    midia: Midia | None = None


class Responder(Protocol):
    async def __call__(self, msg: MensagemRecebida) -> str: ...
