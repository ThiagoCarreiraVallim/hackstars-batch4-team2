"""Contexto de cada mensagem (quem fala, qual mensagem) e sessão por número."""

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Literal

from agent.backend.modelos import Filial, Foto, Pessoa

FUSO_MT = timezone(timedelta(hours=-4))  # Cuiabá, sem horário de verão
MAX_FOTOS_SESSAO = 8

TipoRegistro = Literal["km", "chamado", "comprovante", "checklist", "utilizacao"]


@dataclass
class Pendente:
    """Gravação preparada e mostrada à pessoa, esperando o "sim" (R10)."""

    tipo: TipoRegistro
    dados: dict[str, Any]
    resumo: str
    id_mensagem: str  # mensagem em que a prévia foi feita


@dataclass
class AtendimentoAtivo:
    """OS aberta em silêncio no início da conversa (vai para o checkpoint)."""

    id: str
    codigo: str
    ultima_atividade: str  # ISO 8601; passou da inatividade, a próxima mensagem abre outra


@dataclass
class Sessao:
    pendente: Pendente | None = None
    ultima_foto: Foto | None = None
    # fotos recebidas desde o último checklist gravado (frente, laterais, traseira, painel)
    fotos: list[Foto] = field(default_factory=list)
    atendimento: AtendimentoAtivo | None = None

    def guardar_foto(self, foto: Foto) -> None:
        self.ultima_foto = foto
        self.fotos = [*self.fotos, foto][-MAX_FOTOS_SESSAO:]


@dataclass
class Contexto:
    pessoa: Pessoa
    filial: Filial | None
    id_mensagem: str
    hoje: date
    sessao: Sessao = field(default_factory=Sessao)
    agora: datetime | None = None  # horário de Cuiabá; None = meio-dia de `hoje`

    @property
    def momento(self) -> datetime:
        return self.agora or datetime.combine(self.hoje, time(12), FUSO_MT)

    @property
    def atendimento_id(self) -> str | None:
        return self.sessao.atendimento.id if self.sessao.atendimento else None
