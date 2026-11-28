"""Lembrete do checklist semanal: texto pela LLM, histórico, lote e POST /lembretes/checklist."""

from datetime import UTC, datetime

import pytest
from apoio_agente import HOJE, JOAO, MARIA, ModeloFalso, mensagem, modelo
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage, HumanMessage

import agent.app as modulo_app
from agent.app import criar_app
from agent.backend.mock import MockBackend
from agent.config import Settings
from agent.core import Agente
from agent.core.prompt import MARCA_LEMBRETE, prompt_lembrete_checklist
from agent.lembretes import CondutorLembrete, enviar_lembrete, processar_lembretes

ULTIMO = datetime(2026, 11, 20, 15, tzinfo=UTC)  # 11:00 em Cuiabá: 8 dias antes de HOJE


class ModeloQuebrado(ModeloFalso):
    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        raise RuntimeError("llm fora")


class ClienteFalso:
    def __init__(self, falhar_em: str | None = None) -> None:
        self.textos: list[tuple[str, str]] = []
        self.falhar_em = falhar_em

    async def enviar_texto(self, numero, texto, delay_ms=0):
        if numero == self.falhar_em:
            raise ConnectionError("evolution fora")
        self.textos.append((numero, texto))

    async def enviar_presenca(self, numero):
        return None

    async def baixar_midia_base64(self, mensagem):
        return {}


def novo_agente(*respostas, modelo_=None):
    m = modelo_ or modelo(*respostas)
    return Agente(backend=MockBackend(), modelo=m, hoje=lambda: HOJE), m


def item(telefone=JOAO, placa="RQX1A23", ultimo=ULTIMO):
    return CondutorLembrete(telefone=telefone, placa=placa, ultimo_checklist_em=ultimo)


# --- texto e histórico (core) ---


def test_prompt_traz_placa_e_dias():
    assert "RQX1A23" in prompt_lembrete_checklist("João", "RQX1A23", 8)
    assert "há 8 dia(s)" in prompt_lembrete_checklist("João", "RQX1A23", 8)
    assert "nenhum checklist registrado" in prompt_lembrete_checklist("João", "RQX1A23", None)


async def test_texto_vem_da_llm_com_dias_desde_o_ultimo():
    ag, m = novo_agente("Olá, João. Falta o checklist da **RQX1A23**.")
    pessoa = await ag.backend.pessoa_por_telefone(JOAO)
    texto = await ag.cobrar_checklist(pessoa, "RQX1A23", ULTIMO)
    assert texto == "Olá, João. Falta o checklist da *RQX1A23*."
    sistema = m.recebidas[0][0].content
    assert "João" in sistema and "RQX1A23" in sistema and "há 8 dia(s)" in sistema


@pytest.mark.parametrize("modelo_", [ModeloQuebrado(responses=[]), modelo("   ")])
async def test_reserva_quando_llm_falha_ou_volta_vazia(modelo_):
    ag, _ = novo_agente(modelo_=modelo_)
    pessoa = await ag.backend.pessoa_por_telefone(JOAO)
    texto = await ag.cobrar_checklist(pessoa, "RQX1A23", None)
    assert texto.startswith("Olá, João.") and "*RQX1A23*" in texto and "cartão" in texto


async def test_lembrete_fica_no_historico_da_resposta_seguinte():
    ag, m = novo_agente("Lembrete: falta o checklist da RQX1A23.", "Mande a foto da frente.")
    pessoa = await ag.backend.pessoa_por_telefone(JOAO)
    texto = await ag.cobrar_checklist(pessoa, "RQX1A23", ULTIMO)
    await ag.registrar_lembrete(JOAO, texto)

    snap = await ag.grafo.aget_state({"configurable": {"thread_id": JOAO}})
    marca, enviada = snap.values["messages"]
    assert isinstance(marca, HumanMessage) and marca.content == MARCA_LEMBRETE
    assert isinstance(enviada, AIMessage) and enviada.content == texto

    r = await ag.responder(mensagem(JOAO, "como faço?", "r1"))
    assert r == "Mande a foto da frente."
    conteudos = [x.content for x in m.recebidas[1]]
    assert MARCA_LEMBRETE in conteudos and texto in conteudos and "como faço?" in conteudos


# --- lote (agent/lembretes.py) ---


async def test_enviar_lembrete_envia_e_grava():
    ag, _ = novo_agente("Falta o checklist.")
    cliente = ClienteFalso()
    assert await enviar_lembrete(item(), ag, cliente) is True
    assert cliente.textos == [(JOAO, "Falta o checklist.")]
    snap = await ag.grafo.aget_state({"configurable": {"thread_id": JOAO}})
    assert len(snap.values["messages"]) == 2


async def test_enviar_lembrete_sem_cadastro_nao_envia():
    ag, m = novo_agente("não devia")
    cliente = ClienteFalso()
    assert await enviar_lembrete(item(telefone="5511988887777"), ag, cliente) is False
    assert cliente.textos == [] and m.recebidas == []


async def test_lote_segue_quando_um_item_falha(caplog):
    caplog.set_level("INFO")
    ag, _ = novo_agente("Lembrete.")
    cliente = ClienteFalso(falhar_em=JOAO)

    async def obter():
        return ag

    itens = [item(), item(telefone="5511988887777"), item(telefone=MARIA, placa="SBR2C34")]
    await processar_lembretes(itens, cliente, obter)
    assert cliente.textos == [(MARIA, "Lembrete.")]
    log = caplog.text
    assert "item=0 erro=ConnectionError" in log and "sem cadastro item=1" in log
    assert JOAO not in log and MARIA not in log  # LGPD: nada de número no log


async def test_lote_sem_agente_nao_levanta(caplog):
    async def obter():
        raise ValueError("OPENROUTER_API_KEY não configurada")

    cliente = ClienteFalso()
    await processar_lembretes([item()], cliente, obter)
    assert cliente.textos == [] and "lembretes sem agente erro=ValueError" in caplog.text


def test_placa_normalizada_e_invalida():
    assert item(placa="rqx-1a23").placa == "RQX1A23"
    with pytest.raises(ValueError):
        item(placa="12345")


# --- endpoint ---

CORPO = {
    "semana_inicio": "2026-11-23",
    "condutores": [
        {"telefone": JOAO, "placa": "RQX1A23", "ultimo_checklist_em": "2026-11-20T15:00:00Z"},
        {"telefone": MARIA, "placa": "SBR2C34", "ultimo_checklist_em": None},
    ],
}
TOKEN = {"x-lembrete-token": "segredo"}


def montar(dia="2026-11-28", **config):
    lotes = []

    async def lembretes(itens, cliente):
        lotes.append([i.telefone for i in itens])

    config.setdefault("agente_ambiente", "producao")
    config.setdefault("lembrete_token", "segredo")
    dias = iter([dia] if isinstance(dia, str) else dia)
    app = criar_app(
        settings=Settings(**config),
        cliente=ClienteFalso(),
        responder=lambda msg: None,
        lembretes=lembretes,
        hoje=lambda: next(dias),
    )
    return TestClient(app), lotes


def test_endpoint_aceita_e_dedupe_no_mesmo_dia():
    http, lotes = montar(dia=["2026-11-28", "2026-11-28", "2026-11-29"])
    r = http.post("/lembretes/checklist", json=CORPO, headers=TOKEN)
    assert r.status_code == 202 and r.json() == {"aceitos": 2, "ignorados": 0}
    assert lotes == [[JOAO, MARIA]]
    r = http.post("/lembretes/checklist", json=CORPO, headers=TOKEN)
    assert r.json() == {"aceitos": 0, "ignorados": 2} and len(lotes) == 1
    r = http.post("/lembretes/checklist", json=CORPO, headers=TOKEN)  # dia seguinte
    assert r.json() == {"aceitos": 2, "ignorados": 0}


@pytest.mark.parametrize(
    ("config", "headers", "status"),
    [
        ({"lembrete_token": ""}, TOKEN, 503),
        ({}, {}, 401),
        ({}, {"x-lembrete-token": "errado"}, 401),
    ],
)
def test_endpoint_token(config, headers, status):
    http, lotes = montar(**config)
    assert http.post("/lembretes/checklist", json=CORPO, headers=headers).status_code == status
    assert lotes == []


@pytest.mark.parametrize(
    "corpo",
    [
        {"condutores": []},
        {"semana_inicio": "2026-11-23", "condutores": [{"telefone": "abc", "placa": "RQX1A23"}]},
        {
            "semana_inicio": "2026-11-23",
            "condutores": [
                {"telefone": JOAO, "placa": "RQX1A23", "ultimo_checklist_em": "2026-11-20T15:00"}
            ],
        },
    ],
)
def test_endpoint_corpo_invalido(corpo):
    http, _ = montar()
    assert http.post("/lembretes/checklist", json=corpo, headers=TOKEN).status_code == 422


def test_endpoint_respeita_allowlist():
    http, lotes = montar(numeros_permitidos=MARIA)
    r = http.post("/lembretes/checklist", json=CORPO, headers=TOKEN)
    assert r.json() == {"aceitos": 1, "ignorados": 1} and lotes == [[MARIA]]


async def test_lembretes_padrao_usa_o_agente(monkeypatch):
    import agent.core as core

    ag, _ = novo_agente("Falta o checklist.")

    async def obter():
        return ag

    monkeypatch.setattr(core, "obter_agente", obter)
    cliente = ClienteFalso()
    await modulo_app._lembretes_padrao([item()], cliente)
    assert cliente.textos == [(JOAO, "Falta o checklist.")]
    assert len(modulo_app._hoje_mt()) == 10
