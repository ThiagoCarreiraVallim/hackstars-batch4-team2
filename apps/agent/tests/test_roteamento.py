"""Roteamento por papel no WhatsApp (#101): condutor no grafo atual, os outros no analítico,
e quem tem os dois troca com "modo gestor" / "modo condutor"."""

import pytest

from agent.backend.modelos import IdentidadeAgente
from agent.config import Settings
from agent.core import Agente
from agent.core.gestores import MSG_ATIVADO, RespostaUsuario, msg_consentimento
from agent.core.roteamento import (
    MSG_MODO_CONDUTOR,
    MSG_MODO_GESTOR,
    MSG_SEM_MODO_GESTOR,
    comando_modo,
    papel_analitico,
)
from tests.apoio_agente import ANA, JOAO, LUCAS, backend_mock, mensagem, modelo

HELENA = "5566999990090"  # diretoria, sem cadastro de condutor


class AnaliticoFalso:
    def __init__(self) -> None:
        self.perguntas: list[tuple[str, str]] = []

    async def __call__(self, ident: IdentidadeAgente, msg) -> RespostaUsuario:
        self.perguntas.append((ident.usuario_id or "", msg.texto))
        return RespostaUsuario(texto="analítico", ferramentas=["gastos_por_periodo"])


def agente(*respostas, usuarios: dict[str, IdentidadeAgente] | None = None):
    backend = backend_mock()
    original = backend.identidade

    async def identidade(telefone: str) -> IdentidadeAgente:
        return (usuarios or {}).get(telefone) or await original(telefone)

    backend.identidade = identidade  # type: ignore[method-assign]
    analitico = AnaliticoFalso()
    ag = Agente(backend=backend, modelo=modelo(*respostas), responder_usuario=analitico)
    return ag, analitico, backend


def usuario(uid: str, papel: str, consentimento: bool = True, condutor: str | None = None):
    return IdentidadeAgente(
        tipo="usuario",
        usuario_id=uid,
        condutor_id=condutor,
        papeis=[papel],
        nome_curto="Ana",
        consentimento=consentimento,
    )


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("modo gestor", "gestor"),
        ("Modo  Gestor!", "gestor"),
        ("MODO CONDUTOR", "condutor"),
        ("modo condutor.", "condutor"),
        ("modo", None),
        ("quero o modo gestor", None),
    ],
)
def test_comando_modo(texto, esperado):
    assert comando_modo(texto) == esperado


def test_papeis_analiticos():
    for papel in ("gestor_filial", "gestao_frota", "diretoria"):
        assert papel_analitico([papel])
    assert not papel_analitico(["condutor"])
    # papéis extintos no #127 não abrem o grafo analítico
    for legado in ("prestador", "financeiro", "admin_ti"):
        assert not papel_analitico([legado])


async def test_condutor_fica_no_grafo_atual():
    ag, analitico, _ = agente("Oi, João!")
    assert await ag.responder(mensagem(JOAO, "oi", "r1")) == "Oi, João!"
    assert analitico.perguntas == []


async def test_diretoria_sem_cadastro_de_condutor_vai_ao_analitico():
    ag, analitico, backend = agente("não devia")
    backend.consentimentos["u-diretoria"] = True
    assert await ag.responder(mensagem(HELENA, "quanto gastamos?", "r1")) == "analítico"
    assert analitico.perguntas == [("u-diretoria", "quanto gastamos?")]
    assert backend.perguntas[0].ferramentas == ["gastos_por_periodo"]
    assert ag.modelo.recebidas == []


async def test_gestor_com_os_dois_papeis_comeca_no_analitico_e_troca_de_modo():
    ag, analitico, _ = agente(
        "Sua Hilux está liberada.", usuarios={ANA: usuario("u-ana", "gestor_filial")}
    )
    assert await ag.responder(mensagem(ANA, "resumo da filial", "r1")) == "analítico"

    assert await ag.responder(mensagem(ANA, "modo condutor", "r2")) == MSG_MODO_CONDUTOR
    assert await ag.responder(mensagem(ANA, "meu carro tá liberado?", "r3")) == (
        "Sua Hilux está liberada."
    )
    assert await ag.responder(mensagem(ANA, "Modo gestor", "r4")) == MSG_MODO_GESTOR
    assert await ag.responder(mensagem(ANA, "e os bloqueados?", "r5")) == "analítico"
    assert [t for _, t in analitico.perguntas] == ["resumo da filial", "e os bloqueados?"]


async def test_gestor_que_a_api_nao_conhece_segue_no_grafo_do_condutor():
    # mock: a Ana (gestor_filial) não é usuária do sistema → ferramentas de gestão da #40
    ag, analitico, _ = agente("Resumo da filial: tudo em dia.")
    assert await ag.responder(mensagem(ANA, "resumo", "r1")) == "Resumo da filial: tudo em dia."
    assert analitico.perguntas == []


async def test_condutor_que_tambem_e_usuario_escolhe_modo_gestor_com_consentimento():
    joao = usuario("u-joao", "gestao_frota", consentimento=False, condutor="p-joao")
    ag, analitico, backend = agente("Oi, João!", usuarios={JOAO: joao})
    # padrão do condutor: grafo atual, sem consultar a identidade
    assert await ag.responder(mensagem(JOAO, "oi", "r1")) == "Oi, João!"
    assert await ag.responder(mensagem(JOAO, "modo gestor", "r2")) == msg_consentimento("Ana")
    assert await ag.responder(mensagem(JOAO, "SIM", "r3")) == MSG_ATIVADO
    assert backend.consentimentos == {"u-joao": True}
    joao.consentimento = True
    assert await ag.responder(mensagem(JOAO, "gastos?", "r4")) == "analítico"


async def test_modo_gestor_negado_para_quem_so_e_condutor():
    ag, analitico, _ = agente("Oi, Lucas!")
    assert await ag.responder(mensagem(JOAO, "modo gestor", "r1")) == MSG_SEM_MODO_GESTOR
    sem_papel = usuario("u-x", "prestador")
    ag2, _, _ = agente(usuarios={LUCAS: sem_papel})
    assert await ag2.responder(mensagem(LUCAS, "modo gestor", "r2")) == MSG_SEM_MODO_GESTOR
    assert analitico.perguntas == []


def test_de_settings_usa_o_analitico_com_a_api(monkeypatch):
    s = Settings(
        _env_file=None,
        openrouter_api_key="k",
        backend_modo="api",
        backend_url="http://api.test",
        backend_token="servico",
    )
    ag = Agente.de_settings(s)
    from agent.analitico import ResponderAnalitico

    assert isinstance(ag.gestores.responder_usuario, ResponderAnalitico)
    mock = Agente.de_settings(Settings(_env_file=None, openrouter_api_key="k"))
    assert not isinstance(mock.gestores.responder_usuario, ResponderAnalitico)
