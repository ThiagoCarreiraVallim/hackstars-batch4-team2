"""Contexto de cada mensagem (quem fala, qual mensagem) e sessão por número."""

from dataclasses import dataclass, field
from datetime import date
from typing import Any, Literal

from agente_whatsapp.backend.modelos import Filial, Foto, Pessoa

TipoRegistro = Literal["km", "chamado", "comprovante"]


@dataclass
class Pendente:
    """Gravação preparada e mostrada à pessoa, esperando o "sim" (R10)."""

    tipo: TipoRegistro
    dados: dict[str, Any]
    resumo: str
    id_mensagem: str  # mensagem em que a prévia foi feita


@dataclass
class Sessao:
    pendente: Pendente | None = None
    ultima_foto: Foto | None = None


@dataclass
class Contexto:
    pessoa: Pessoa
    filial: Filial | None
    id_mensagem: str
    hoje: date
    sessao: Sessao = field(default_factory=Sessao)
