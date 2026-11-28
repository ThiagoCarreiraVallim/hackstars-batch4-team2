"""Apoio aos testes do agente: modelo falso, mensagens e contexto (sem rede)."""

from datetime import UTC, date, datetime
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage

from agente_whatsapp.agente.contexto import Contexto, Sessao
from agente_whatsapp.backend.mock import MockBackend
from agente_whatsapp.contrato import MensagemRecebida, Midia

HOJE = date(2026, 11, 28)
JOAO = "5566999990001"  # condutor Sinop, Hilux RQX1A23
MARIA = "5566999990002"  # condutora Sorriso, Strada SBR2C34 (cartão bloqueado)
ANA = "5566999990010"  # gestor_filial Sinop
LUCAS = "5566999990099"  # gestao_frota


class ModeloFalso(FakeMessagesListChatModel):
    """Devolve as respostas em ordem e guarda o que recebeu em cada chamada."""

    recebidas: list[list[BaseMessage]] = []

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ModeloFalso":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.recebidas.append(list(messages))
        return super()._generate(messages, stop=stop, run_manager=run_manager, **kwargs)


def modelo(*respostas: AIMessage | str) -> ModeloFalso:
    msgs = [AIMessage(content=r) if isinstance(r, str) else r for r in respostas]
    return ModeloFalso(responses=msgs, recebidas=[])


def chamar(nome: str, args: dict | None = None, id_: str = "call-1") -> AIMessage:
    return AIMessage(content="", tool_calls=[{"name": nome, "args": args or {}, "id": id_}])


def mensagem(numero: str, texto: str, id_mensagem: str, midia: Midia | None = None):
    return MensagemRecebida(
        numero=numero,
        texto=texto,
        id_mensagem=id_mensagem,
        recebida_em=datetime(2026, 11, 28, 12, tzinfo=UTC),
        midia=midia,
    )


async def contexto(backend: MockBackend, numero: str, id_mensagem: str = "m1", sessao=None):
    pessoa = await backend.pessoa_por_telefone(numero)
    assert pessoa is not None
    return Contexto(
        pessoa=pessoa,
        filial=await backend.filial(pessoa.filial_id),
        id_mensagem=id_mensagem,
        hoje=HOJE,
        sessao=sessao or Sessao(),
    )
