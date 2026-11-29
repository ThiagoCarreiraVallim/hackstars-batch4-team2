"""Usuários do sistema que não são condutores (gestores, diretoria, financeiro, TI) no
WhatsApp (#100): identidade pela API, consentimento LGPD (SIM / SAIR), limite de perguntas
por hora e auditoria `agente.pergunta` (tamanho e ferramentas, nunca o texto).

O condutor não passa por aqui: o agente o reconhece antes, por `pessoa_por_telefone`. Quem
responde às perguntas do gestor é o `ResponderUsuario`: o grafo analítico (#101,
`agent/analitico/`) com a API real, ou o aviso `responder_em_breve` no mock.
"""

from __future__ import annotations

import logging
import re
import time
import unicodedata
from collections import deque
from collections.abc import Callable
from typing import Literal, Protocol

from pydantic import BaseModel, Field

from agent.backend.base import BackendFrota
from agent.backend.modelos import IdentidadeAgente, PerguntaAgente
from agent.contrato import MensagemRecebida

log = logging.getLogger(__name__)

LIMITE_POR_HORA = 30
JANELA_S = 3600.0


def msg_consentimento(nome: str | None) -> str:
    ola = f"Olá, {nome}!" if nome else "Olá!"
    return (
        f"{ola} Sou o assistente da frota da Amazônia Máquinas. Por aqui você vai poder "
        "consultar gastos, abastecimentos, veículos, checklists e relatórios da sua área de "
        "acesso no sistema.\n\n"
        "Suas perguntas ficam registradas para auditoria (quem perguntou, quando e o que foi "
        "consultado).\n\n"
        "Responda *SIM* para ativar. Para desativar quando quiser, envie *SAIR*."
    )


MSG_ATIVADO = (
    "Pronto, seu acesso ao assistente está ativo. Pode mandar sua pergunta. "
    "Para desativar, envie *SAIR*."
)
MSG_REVOGADO = (
    "Seu acesso ao assistente foi desativado e não vou responder suas perguntas por aqui. "
    "Para ativar de novo, envie *SIM*."
)
MSG_LIMITE = (
    "Você chegou ao limite de {limite} perguntas por hora. Tente de novo daqui a pouco "
    "ou consulte o painel do sistema."
)
MSG_EM_BREVE = (
    "Recebi sua pergunta, {nome}. As consultas de gestão pelo WhatsApp ainda estão sendo "
    "liberadas; por enquanto, use o painel do sistema."
)

Comando = Literal["sim", "sair"]


def comando(texto: str) -> Comando | None:
    """SIM ou SAIR sozinhos na mensagem (sem acento, maiúsculas e pontuação)."""
    sem = unicodedata.normalize("NFD", texto.strip().casefold())
    limpo = re.sub(r"[^a-z]", "", "".join(c for c in sem if not unicodedata.combining(c)))
    if limpo == "sim":
        return "sim"
    if limpo == "sair":
        return "sair"
    return None


class LimitePorHora:
    """Janela deslizante por chave (usuario_id), na memória do processo."""

    def __init__(
        self,
        maximo: int = LIMITE_POR_HORA,
        janela_s: float = JANELA_S,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self.maximo = maximo
        self.janela_s = janela_s
        self._relogio = relogio
        self._marcas: dict[str, deque[float]] = {}

    def permitir(self, chave: str) -> bool:
        """True e conta a pergunta; False se a chave já fez `maximo` na janela."""
        agora = self._relogio()
        marcas = self._marcas.setdefault(chave, deque())
        while marcas and agora - marcas[0] >= self.janela_s:
            marcas.popleft()
        if len(marcas) >= self.maximo:
            return False
        marcas.append(agora)
        return True


class RespostaUsuario(BaseModel):
    texto: str
    # nomes das ferramentas usadas (vão para a auditoria)
    ferramentas: list[str] = Field(default_factory=list)


class ResponderUsuario(Protocol):
    async def __call__(
        self, identidade: IdentidadeAgente, msg: MensagemRecebida
    ) -> RespostaUsuario: ...


async def responder_em_breve(
    identidade: IdentidadeAgente, msg: MensagemRecebida
) -> RespostaUsuario:
    """Padrão até o grafo analítico (#101): avisa, sem consultar nada."""
    return RespostaUsuario(texto=MSG_EM_BREVE.format(nome=identidade.nome_curto or "tudo bem"))


class AtendimentoGestor:
    def __init__(
        self,
        backend: BackendFrota,
        *,
        responder: ResponderUsuario | None = None,
        limite: LimitePorHora | None = None,
    ) -> None:
        self.backend = backend
        self.responder_usuario = responder or responder_em_breve
        self.limite = limite or LimitePorHora()

    async def identificar(self, msg: MensagemRecebida) -> IdentidadeAgente | None:
        """Usuário ativo com usuario_id; None = desconhecido (ou a API não respondeu)."""
        try:
            ident = await self.backend.identidade(msg.numero)
        except Exception as exc:
            log.warning("identidade falhou id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
            return None
        if ident.tipo != "usuario" or not ident.usuario_id:
            return None
        return ident

    async def responder(self, msg: MensagemRecebida) -> str | None:
        """Resposta para um usuário do sistema; None = número desconhecido."""
        ident = await self.identificar(msg)
        if ident is None:
            return None
        usuario_id = ident.usuario_id or ""
        cmd = comando(msg.texto)
        if cmd == "sair":
            if ident.consentimento:
                await self.backend.definir_consentimento(usuario_id, False)
                log.info("consentimento revogado id=%s", msg.id_mensagem)
            return MSG_REVOGADO
        if not ident.consentimento:
            if cmd == "sim":
                await self.backend.definir_consentimento(usuario_id, True)
                log.info("consentimento dado id=%s", msg.id_mensagem)
                return MSG_ATIVADO
            return msg_consentimento(ident.nome_curto)
        if cmd == "sim" and not await self._aguardando(ident):
            return MSG_ATIVADO
        if not self.limite.permitir(usuario_id):
            log.info("limite por hora id=%s", msg.id_mensagem)
            return MSG_LIMITE.format(limite=self.limite.maximo)
        resposta = await self.responder_usuario(ident, msg)
        await self._auditar(ident, msg, resposta)
        return resposta.texto

    async def _aguardando(self, ident: IdentidadeAgente) -> bool:
        """O responder espera um sim/não (escrita no portão do grafo analítico)?"""
        aguardando = getattr(self.responder_usuario, "aguardando", None)
        if aguardando is None:
            return False
        try:
            return bool(await aguardando(ident))
        except Exception as exc:  # sem checkpoint legível, o SIM vale como consentimento
            log.warning("pendente ilegivel erro=%s", type(exc).__name__)
            return False

    async def _auditar(
        self, ident: IdentidadeAgente, msg: MensagemRecebida, resposta: RespostaUsuario
    ) -> None:
        pergunta = PerguntaAgente(
            usuario_id=ident.usuario_id or "",
            tamanho=len(msg.texto),
            ferramentas=resposta.ferramentas,
        )
        try:
            await self.backend.registrar_pergunta(pergunta)
        except Exception as exc:  # a resposta já existe: não some por falha na auditoria
            log.warning("auditoria falhou id=%s erro=%s", msg.id_mensagem, type(exc).__name__)
