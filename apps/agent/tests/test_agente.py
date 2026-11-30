import base64

import pytest
from apoio_agente import HOJE, JOAO, chamar, mensagem, modelo
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

import agent.core as agente_mod
from agent.backend.mock import MockBackend
from agent.config import Settings
from agent.contrato import Midia
from agent.core import (
    MSG_DESCONHECIDO,
    MSG_ERRO,
    Agente,
    configurar,
    criar_modelo,
    foto_de,
    mensagem_humana,
    responder,
    texto_final,
)

FOTO = base64.b64encode(b"\xff\xd8painel").decode()


def novo_agente(*respostas, backend=None):
    m = modelo(*respostas)
    return Agente(backend=backend or MockBackend(), modelo=m, hoje=lambda: HOJE), m


async def test_numero_desconhecido_nao_chama_modelo():
    ag, m = novo_agente("não devia")
    r = await ag.responder(mensagem("5511988887777", "qual meu carro?", "x1"))
    assert r == MSG_DESCONHECIDO and m.recebidas == []


async def test_consulta_com_tool():
    ag, m = novo_agente(chamar("meu_veiculo"), "Sua **Hilux** RQX1A23 está liberada.")
    r = await ag.responder(mensagem(JOAO, "meu cartão tá liberado?", "x1"))
    assert r == "Sua *Hilux* RQX1A23 está liberada."
    sistema, *_ = m.recebidas[0]
    assert "João" in sistema.content and "condutor" in sistema.content
    tool_msg = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert "LIBERADO" in tool_msg.content


async def test_fluxo_confirmacao_em_duas_mensagens():
    backend = MockBackend()
    ag, m = novo_agente(
        chamar("registrar_km", {"km": 48300}),
        "Registrar *48.300 km* na Hilux. Confirma?",
        chamar("confirmar_registro", id_="call-2"),
        "Pronto, km registrado.",
        backend=backend,
    )
    r1 = await ag.responder(mensagem(JOAO, "km 48300", "w1"))
    assert "Confirma?" in r1 and backend.registros_km == []
    r2 = await ag.responder(mensagem(JOAO, "sim", "w2"))
    assert r2 == "Pronto, km registrado."
    assert backend.registros_km[0].id_mensagem == "w2"
    assert backend.registros_km[0].origem == "whatsapp"
    # o histórico do mesmo número foi mantido pelo checkpointer
    assert any(isinstance(x, HumanMessage) and x.content == "km 48300" for x in m.recebidas[2])


async def test_modelo_nao_grava_sem_resposta_da_pessoa():
    backend = MockBackend()
    ag, m = novo_agente(
        AIMessage(
            content="",
            tool_calls=[
                {"name": "registrar_km", "args": {"km": 48300}, "id": "a"},
                {"name": "confirmar_registro", "args": {}, "id": "b"},
            ],
        ),
        "Confirma?",
        backend=backend,
    )
    await ag.responder(mensagem(JOAO, "km 48300", "w1"))
    assert backend.registros_km == []


async def test_foto_vai_multimodal_e_fica_na_sessao():
    backend = MockBackend()
    ag, m = novo_agente(
        chamar("registrar_km", {"km": 48300, "da_foto": True}),
        "Li 48.300 km. Confirma?",
        backend=backend,
    )
    midia = Midia(tipo="imagem", mimetype="image/jpeg", base64=FOTO, legenda="painel")
    await ag.responder(mensagem(JOAO, "", "w1", midia))
    humana = m.recebidas[0][-1]
    assert isinstance(humana.content, list)
    assert humana.content[1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    sessao = ag.sessoes["p-joao"]
    assert sessao.ultima_foto is not None and sessao.pendente.dados["fonte"] == "foto"


def test_mensagem_humana_variantes():
    assert foto_de(Midia(tipo="imagem", base64="%%%")) is None
    assert foto_de(Midia(tipo="audio", base64=FOTO)) is None
    audio = mensagem_humana(mensagem(JOAO, "", "1", Midia(tipo="audio")), None)
    assert "um áudio" in audio.content
    loc = mensagem_humana(
        mensagem(JOAO, "aqui", "1", Midia(tipo="localizacao", latitude=-11.8, longitude=-55.5)),
        None,
    )
    assert "-11.8" in loc.content
    falhou = mensagem_humana(mensagem(JOAO, "", "1", Midia(tipo="imagem")), None)
    assert "não consegui baixá-la" in falhou.content
    assert mensagem_humana(mensagem(JOAO, "", "1"), None).content == "(mensagem vazia)"


def test_texto_final():
    assert texto_final([AIMessage(content=[{"type": "text", "text": "oi"}, "!"])]) == "oi!"
    assert texto_final([HumanMessage(content="x")]) == ""


async def test_erro_do_modelo_vira_resposta_amigavel():
    ag, _ = novo_agente()  # sem respostas: o modelo falso estoura
    ag.grafo = None  # qualquer falha interna
    assert await ag.responder(mensagem(JOAO, "oi", "e1")) == MSG_ERRO


async def test_erro_de_backend_na_tool_nao_vaza():
    backend = MockBackend()

    async def quebra(_):
        raise RuntimeError("db fora")

    backend.ultimo_checklist = quebra
    ag, m = novo_agente(chamar("meu_veiculo"), "Sistema fora, tente mais tarde.", backend=backend)
    r = await ag.responder(mensagem(JOAO, "meu carro", "e2"))
    assert r == "Sistema fora, tente mais tarde."
    tool_msg = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert "db fora" not in tool_msg.content


async def test_mesma_mensagem_reentregue_nao_roda_de_novo():
    ag, m = novo_agente("Olá!", "segunda")
    assert await ag.responder(mensagem(JOAO, "oi", "d1")) == "Olá!"
    assert await ag.responder(mensagem(JOAO, "oi", "d1")) == "Olá!"
    assert len(m.recebidas) == 1


async def test_responder_modulo(monkeypatch):
    ag, _ = novo_agente("oi de novo")
    configurar(ag)
    try:
        assert await responder(mensagem(JOAO, "oi", "r1")) == "oi de novo"
    finally:
        configurar(None)
    monkeypatch.setattr(agente_mod, "get_settings", lambda: Settings(openrouter_api_key=""))
    assert await responder(mensagem(JOAO, "oi", "r2")) == MSG_ERRO


def test_criar_modelo():
    with pytest.raises(ValueError):
        criar_modelo(Settings(openrouter_api_key=""))
    m = criar_modelo(Settings(openrouter_api_key="sk-teste", openrouter_model="x/y"))
    assert m.model_name == "x/y" and "openrouter" in str(m.openai_api_base)
    assert m.max_tokens == 2048
    m = criar_modelo(Settings(openrouter_api_key="sk-teste", openrouter_max_tokens=512))
    assert m.max_tokens == 512
    ag = Agente.de_settings(Settings(openrouter_api_key="sk-teste"))
    assert isinstance(ag.backend, MockBackend)
