"""Usuários do sistema no WhatsApp (#100): identidade, consentimento, limite e auditoria."""

import httpx
import pytest
import respx

from agent.backend import HttpBackend
from agent.backend.modelos import IdentidadeAgente, PerguntaAgente
from agent.core import MSG_DESCONHECIDO, Agente
from agent.core.gestores import (
    MSG_ATIVADO,
    MSG_REVOGADO,
    AtendimentoGestor,
    LimitePorHora,
    RespostaUsuario,
    comando,
    msg_consentimento,
)
from tests.apoio_agente import JOAO, backend_mock, mensagem, modelo

HELENA = "5566999990090"  # diretoria, sem cadastro de condutor (mock)
BASE = "http://api.test"


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [("SIM", "sim"), (" sim! ", "sim"), ("Sím.", "sim"), ("SAIR", "sair"), ("sair", "sair")],
)
def test_comando_reconhece_sim_e_sair(texto, esperado):
    assert comando(texto) == esperado


@pytest.mark.parametrize("texto", ["", "sim, quanto gastamos?", "simulado", "quero sair cedo"])
def test_comando_ignora_frases(texto):
    assert comando(texto) is None


def test_limite_por_hora_janela_deslizante():
    agora = [0.0]
    limite = LimitePorHora(maximo=2, janela_s=3600, relogio=lambda: agora[0])
    assert limite.permitir("u1") and limite.permitir("u1")
    assert not limite.permitir("u1")
    assert limite.permitir("u2")  # cada usuário tem o seu
    agora[0] = 3600.0
    assert limite.permitir("u1")


def test_texto_de_consentimento():
    texto = msg_consentimento("Helena")
    assert texto.startswith("Olá, Helena!")
    assert "registradas" in texto and "*SIM*" in texto and "*SAIR*" in texto
    assert msg_consentimento(None).startswith("Olá!")


async def test_fluxo_consentimento_pergunta_e_revogacao():
    backend = backend_mock()
    gestores = AtendimentoGestor(backend)

    # 1º contato: pede o consentimento e não registra pergunta
    primeira = await gestores.responder(mensagem(HELENA, "quanto gastamos em outubro?", "m1"))
    assert primeira == msg_consentimento("Helena")
    assert backend.perguntas == []

    assert await gestores.responder(mensagem(HELENA, "SIM", "m2")) == MSG_ATIVADO
    assert backend.consentimentos == {"u-diretoria": True}

    resposta = await gestores.responder(mensagem(HELENA, "quanto gastamos?", "m3"))
    assert resposta is not None and "Helena" in resposta
    assert backend.perguntas == [
        PerguntaAgente(usuario_id="u-diretoria", tamanho=16, ferramentas=[])
    ]
    # SIM de novo só confirma, sem contar como pergunta
    assert await gestores.responder(mensagem(HELENA, "sim", "m4")) == MSG_ATIVADO
    assert len(backend.perguntas) == 1

    assert await gestores.responder(mensagem(HELENA, "SAIR", "m5")) == MSG_REVOGADO
    assert backend.consentimentos == {"u-diretoria": False}
    # revogado: volta a pedir o consentimento
    assert await gestores.responder(mensagem(HELENA, "oi", "m6")) == msg_consentimento("Helena")
    # SAIR sem consentimento não grava nada
    assert await gestores.responder(mensagem(HELENA, "sair", "m7")) == MSG_REVOGADO
    assert backend.consentimentos == {"u-diretoria": False}


async def test_limite_de_perguntas_por_hora_em_pt_br():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True
    gestores = AtendimentoGestor(backend, limite=LimitePorHora(maximo=2))
    for i in range(2):
        await gestores.responder(mensagem(HELENA, "pergunta", f"p{i}"))
    acima = await gestores.responder(mensagem(HELENA, "mais uma", "p3"))
    assert acima == (
        "Você chegou ao limite de 2 perguntas por hora. Tente de novo daqui a pouco "
        "ou consulte o painel do sistema."
    )
    assert len(backend.perguntas) == 2


async def test_responder_injetado_e_ferramentas_na_auditoria():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True

    async def analitico(ident: IdentidadeAgente, msg) -> RespostaUsuario:
        assert ident.papeis == ["diretoria"]
        return RespostaUsuario(texto="R$ 10,00", ferramentas=["gastos_mes"])

    gestores = AtendimentoGestor(backend, responder=analitico)
    assert await gestores.responder(mensagem(HELENA, "gasto?", "a1")) == "R$ 10,00"
    assert backend.perguntas[0].ferramentas == ["gastos_mes"]


async def test_desconhecido_condutor_e_api_fora_devolvem_none():
    backend = backend_mock()
    gestores = AtendimentoGestor(backend)
    assert await gestores.responder(mensagem("5566900000000", "oi", "d1")) is None
    # condutor nunca entra neste fluxo
    assert await gestores.responder(mensagem(JOAO, "oi", "d2")) is None

    class Fora:
        async def identidade(self, telefone):
            raise httpx.ConnectError("fora")

    assert await AtendimentoGestor(Fora()).responder(mensagem(HELENA, "oi", "d3")) is None  # type: ignore[arg-type]


async def test_falha_na_auditoria_nao_derruba_a_resposta():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True

    async def quebrar(_):
        raise httpx.ConnectError("fora")

    backend.registrar_pergunta = quebrar  # type: ignore[method-assign]
    resposta = await AtendimentoGestor(backend).responder(mensagem(HELENA, "oi", "f1"))
    assert resposta is not None and "Helena" in resposta


async def test_agente_condutor_igual_e_usuario_pelo_novo_fluxo():
    backend = backend_mock()
    agente = Agente(backend=backend, modelo=modelo("Oi, João!"))
    assert await agente.responder(mensagem(JOAO, "oi", "g1")) == "Oi, João!"
    assert await agente.responder(mensagem(HELENA, "oi", "g2")) == msg_consentimento("Helena")
    assert await agente.responder(mensagem("5566900000000", "oi", "g3")) == MSG_DESCONHECIDO


async def test_mock_identidade_de_condutor():
    ident = await backend_mock().identidade(JOAO)
    assert ident.tipo == "condutor" and ident.condutor_id and ident.papeis == ["condutor"]


@respx.mock
async def test_http_backend_rotas_do_agente():
    usuario = {
        "tipo": "usuario",
        "usuario_id": "ab000000-0000-4000-8000-000000000001",
        "condutor_id": None,
        "papeis": ["diretoria"],
        "nome_curto": "Helena",
        "consentimento": False,
    }
    respx.get(f"{BASE}/agente/identidade", params={"telefone": HELENA}).respond(json=usuario)
    respx.get(f"{BASE}/agente/identidade", params={"telefone": "5566900000000"}).respond(404)
    consentir = respx.post(f"{BASE}/agente/consentimento").respond(json={})
    perguntar = respx.post(f"{BASE}/agente/perguntas").respond(204)

    b = HttpBackend(BASE, token="token-de-servico")
    ident = await b.identidade("+55 66 99999-0090")
    assert ident.tipo == "usuario" and ident.nome_curto == "Helena"
    assert (await b.identidade("5566900000000")).tipo == "desconhecido"

    await b.definir_consentimento(usuario["usuario_id"], True)
    assert consentir.calls.last.request.content == (
        b'{"usuario_id":"ab000000-0000-4000-8000-000000000001","aceito":true}'
    )
    await b.registrar_pergunta(PerguntaAgente(usuario_id=usuario["usuario_id"], tamanho=5))
    corpo = perguntar.calls.last.request.content.decode()
    assert '"tamanho":5' in corpo and '"canal":"whatsapp"' in corpo
    assert perguntar.calls.last.request.headers["authorization"] == "Bearer token-de-servico"
    await b.aclose()
