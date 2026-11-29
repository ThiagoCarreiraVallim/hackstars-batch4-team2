"""Mensagens de voz: transcrição (OpenRouter com respx) e o fluxo áudio → texto → resposta,
com transcritor falso, no grafo do condutor e no portão do analítico (gestor)."""

import base64
import json

import httpx
import pytest
import respx
from langchain_core.messages import HumanMessage

from agent.config import Settings
from agent.contrato import MensagemRecebida
from agent.core import Agente
from agent.core.gestores import AtendimentoGestor
from agent.whatsapp.processamento import (
    DESCULPA,
    MAX_AUDIO_BYTES,
    MSG_AUDIO_FALHOU,
    MSG_AUDIO_LONGO,
    com_eco,
    processar,
)
from agent.whatsapp.transcricao import TranscricaoVazia, criar_transcritor, formato_audio
from agent.whatsapp.webhook import MensagemEvolution, duracao_audio, parse_webhook
from tests.apoio_agente import HOJE, JOAO, backend_mock, chamar, mensagem, modelo
from tests.apoio_analitico import ApiFalsa, responder
from tests.test_analitico_grafo import SEMANA
from tests.test_app import carregar

AUDIO_B64 = base64.b64encode(b"OggS-audio-simulado").decode()
BASE = "https://openrouter.simulado/api/v1"


class ClienteFalso:
    def __init__(self, base64_audio: str = AUDIO_B64) -> None:
        self.base64_audio = base64_audio
        self.textos: list[str] = []
        self.baixadas = 0

    async def enviar_texto(self, numero, texto, delay_ms=0):
        self.textos.append(texto)

    async def enviar_presenca(self, numero):
        return None

    async def baixar_midia_base64(self, mensagem):
        self.baixadas += 1
        return {"base64": self.base64_audio, "mimetype": "audio/ogg; codecs=opus"}


class TranscritorFalso:
    def __init__(self, texto: str = "", erro: Exception | None = None) -> None:
        self.texto, self.erro = texto, erro
        self.chamadas: list[tuple[str, str | None]] = []

    async def __call__(self, base64_audio: str, mimetype: str | None) -> str:
        self.chamadas.append((base64_audio, mimetype))
        if self.erro is not None:
            raise self.erro
        return self.texto


def evento_audio(numero: str = JOAO, id_: str = "A1", segundos: int = 4) -> MensagemEvolution:
    bruto = carregar("audio")["data"]
    bruto["key"] = {**bruto["key"], "id": id_, "remoteJid": f"{numero}@s.whatsapp.net"}
    bruto["message"]["audioMessage"]["seconds"] = segundos
    [ev] = parse_webhook({"event": "messages.upsert", "data": bruto})
    return ev


def responder_que_guarda(resposta: str = "Anotado."):
    recebidas: list[MensagemRecebida] = []

    async def r(msg):
        recebidas.append(msg)
        return resposta

    return r, recebidas


# --- fluxo no processamento -----------------------------------------------------------------


async def test_audio_vira_texto_e_resposta_com_eco(caplog):
    caplog.set_level("INFO")
    cliente, transcritor = ClienteFalso(), TranscritorFalso("O km hoje é 45.200.")
    r, recebidas = responder_que_guarda("Anotei 45.200 km. Confirma?")
    await processar(evento_audio(), cliente, r, transcritor)
    assert transcritor.chamadas == [(AUDIO_B64, "audio/ogg; codecs=opus")]
    [msg] = recebidas
    assert msg.texto == "O km hoje é 45.200." and msg.midia is None  # áudio não chega ao agente
    assert cliente.textos == ["🎤 Entendi: “O km hoje é 45.200.”\nAnotei 45.200 km. Confirma?"]
    assert "caracteres=19" in caplog.text and "45.200" not in caplog.text  # LGPD


async def test_transcricao_longa_responde_sem_eco():
    longo = "Bom dia, " + "o carro está fazendo um barulho estranho na suspensão. " * 4
    r, recebidas = responder_que_guarda("Vou abrir um chamado.")
    cliente = ClienteFalso()
    await processar(evento_audio(), cliente, r, TranscritorFalso(longo))
    assert recebidas[0].texto == longo.strip()
    assert cliente.textos == ["Vou abrir um chamado."]
    assert com_eco("sim", "") == ""


async def test_audio_longo_pede_audio_mais_curto_sem_baixar():
    cliente, transcritor = ClienteFalso(), TranscritorFalso("não devia")
    r, recebidas = responder_que_guarda()
    await processar(evento_audio(segundos=121), cliente, r, transcritor)
    assert cliente.textos == [MSG_AUDIO_LONGO]
    assert cliente.baixadas == 0 and transcritor.chamadas == [] and recebidas == []


async def test_audio_grande_demais_depois_de_baixar():
    grande = "A" * (MAX_AUDIO_BYTES * 4 // 3 + 8)
    cliente, transcritor = ClienteFalso(grande), TranscritorFalso("não devia")
    r, recebidas = responder_que_guarda()
    await processar(evento_audio(), cliente, r, transcritor)
    assert cliente.textos == [MSG_AUDIO_LONGO] and transcritor.chamadas == [] and recebidas == []


@pytest.mark.parametrize(
    "transcritor", [TranscritorFalso(erro=httpx.ConnectError("x")), TranscritorFalso("   ")]
)
async def test_falha_na_transcricao_pede_para_repetir(transcritor, caplog):
    cliente = ClienteFalso()
    r, recebidas = responder_que_guarda()
    await processar(evento_audio(), cliente, r, transcritor)
    assert cliente.textos == [MSG_AUDIO_FALHOU] and recebidas == []
    assert DESCULPA not in cliente.textos and JOAO not in caplog.text


async def test_audio_sem_base64_pede_para_repetir():
    cliente, transcritor = ClienteFalso(""), TranscritorFalso("não devia")
    r, recebidas = responder_que_guarda()
    await processar(evento_audio(), cliente, r, transcritor)
    assert cliente.textos == [MSG_AUDIO_FALHOU] and transcritor.chamadas == []


async def test_sem_transcritor_o_audio_segue_como_antes():
    r, recebidas = responder_que_guarda()
    await processar(evento_audio(), ClienteFalso(), r)
    assert recebidas[0].midia.tipo == "audio" and recebidas[0].midia.base64 == AUDIO_B64


def test_duracao_audio():
    assert duracao_audio(carregar("audio")["data"]) == 4
    efemera = {"message": {"ephemeralMessage": {"message": {"audioMessage": {"seconds": 90}}}}}
    assert duracao_audio(efemera) == 90
    assert duracao_audio({"message": {"audioMessage": {"seconds": True}}}) is None
    assert duracao_audio({"message": None}) is None


# --- grafos: condutor e portão do gestor ---------------------------------------------------


async def test_condutor_audio_responde_como_texto_e_checkpoint_sem_audio():
    m = modelo(chamar("meu_veiculo"), "Sua Hilux RQX1A23 está liberada.")
    agente = Agente(backend=backend_mock(), modelo=m, hoje=lambda: HOJE)
    cliente = ClienteFalso()
    await processar(
        evento_audio(), cliente, agente.responder, TranscritorFalso("Meu cartão tá ok?")
    )
    humana = next(x for x in m.recebidas[0] if isinstance(x, HumanMessage))
    assert humana.content == "Meu cartão tá ok?"
    assert cliente.textos == ["🎤 Entendi: “Meu cartão tá ok?”\nSua Hilux RQX1A23 está liberada."]
    snap = await agente.grafo.aget_state({"configurable": {"thread_id": JOAO}})
    gravado = json.dumps([str(x.content) for x in snap.values["messages"]])
    assert AUDIO_B64 not in gravado and "áudio" not in gravado


async def test_sim_falado_no_portao_do_gestor_aprova():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True
    m = modelo(chamar("aprovar_checklists"), "Aprovados.")
    api = ApiFalsa(semana=SEMANA)
    r, _ = responder(m, api)
    gestores = AtendimentoGestor(backend, responder=r)
    helena = "5566999990090"

    async def responder_gestor(msg):
        return await gestores.responder(msg) or ""

    assert "Confirma?" in await responder_gestor(mensagem(helena, "aprova tudo", "s1"))
    cliente = ClienteFalso()
    await processar(evento_audio(helena, "s2"), cliente, responder_gestor, TranscritorFalso("Sim."))
    assert [p for p, _ in api.posts] == ["/checklists/ck-1/aprovar", "/checklists/ck-2/aprovar"]
    assert cliente.textos == ["🎤 Entendi: “Sim.”\nAprovados."]
    assert backend.perguntas[-1].tamanho == len("Sim.")


# --- transcritor do OpenRouter --------------------------------------------------------------


def configuracao(**kw) -> Settings:
    base = {"openrouter_api_key": "chave-simulada", "openrouter_base_url": BASE + "/"}
    return Settings(**{**base, **kw})


def test_sem_chave_nao_ha_transcritor():
    assert criar_transcritor(Settings(openrouter_api_key="")) is None


def test_formato_audio():
    assert formato_audio("audio/ogg; codecs=opus") == "ogg"
    assert formato_audio("audio/mpeg") == "mp3"
    assert formato_audio("audio/mp4") == "m4a"
    assert formato_audio(None) == "ogg"


@respx.mock
async def test_transcritor_manda_input_audio_e_le_a_resposta():
    rota = respx.post(f"{BASE}/chat/completions").mock(
        return_value=httpx.Response(200, json={"choices": [{"message": {"content": " Sim. "}}]})
    )
    transcrever = criar_transcritor(configuracao(openrouter_modelo_transcricao="modelo/x"))
    assert await transcrever(AUDIO_B64, "audio/ogg; codecs=opus") == "Sim."
    pedido = rota.calls[0].request
    assert pedido.headers["authorization"] == "Bearer chave-simulada"
    corpo = json.loads(pedido.content)
    assert corpo["model"] == "modelo/x" and corpo["temperature"] == 0
    assert "sem resumir" in corpo["messages"][0]["content"]
    audio = corpo["messages"][1]["content"][1]
    assert audio == {"type": "input_audio", "input_audio": {"data": AUDIO_B64, "format": "ogg"}}


@respx.mock
@pytest.mark.parametrize("conteudo", ["[inaudivel]", "", None])
async def test_transcritor_sem_fala_levanta(conteudo):
    respx.post(f"{BASE}/chat/completions").mock(
        return_value=httpx.Response(200, json={"choices": [{"message": {"content": conteudo}}]})
    )
    with pytest.raises(TranscricaoVazia):
        await criar_transcritor(configuracao())(AUDIO_B64, None)


@respx.mock
async def test_transcritor_erro_http_levanta():
    respx.post(f"{BASE}/chat/completions").mock(return_value=httpx.Response(500))
    with pytest.raises(httpx.HTTPStatusError):
        await criar_transcritor(configuracao())(AUDIO_B64, None)


def test_app_usa_o_transcritor_injetado():
    from fastapi.testclient import TestClient

    from agent.app import criar_app

    cliente = ClienteFalso()
    r, recebidas = responder_que_guarda("ok")
    app = criar_app(
        settings=Settings(agente_ambiente="producao"),
        cliente=cliente,
        responder=r,
        transcrever=TranscritorFalso("Bom dia"),
    )
    TestClient(app).post("/webhook/evolution", json=carregar("audio"))
    assert recebidas[0].texto == "Bom dia" and cliente.textos == ["🎤 Entendi: “Bom dia”\nok"]
