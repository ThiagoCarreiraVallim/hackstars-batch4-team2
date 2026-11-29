"""Rotas do chat web (#105): credenciais, corpo, erros antes do stream, SSE, histórico e
cancelamento pelo `http.disconnect`."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from agent.analitico.api import ResultadoMcp
from agent.app import criar_app
from agent.chat_web import ServicoChat, obter_servico_padrao
from agent.config import Settings
from tests.apoio_agente import chamar, modelo
from tests.apoio_analitico import GASTOS, ApiFalsa, chat_web, ler_quadros
from tests.test_analitico_grafo import SEMANA

SEGREDO = "segredo-do-chat-web-123"
TOKEN = "token-delegado-da-api-456"
CABECALHOS = {"x-chat-token": SEGREDO, "authorization": f"Bearer {TOKEN}"}
CONVERSA = "6f1b6c2e-7d1c-4a55-9d7b-0f3c2b9a1e10"
OK_GASTOS = ResultadoMcp(texto="Diesel em outubro: R$ 12.345,67.", artefato=GASTOS)
RESPOSTA = "Em outubro, o diesel custou R$ 12.345,67."


class Montagem:
    def __init__(self, m, api: ApiFalsa, *, servico: bool = True, **config: Any) -> None:
        self.api = api
        self.tokens: list[str] = []
        self.chat = chat_web(m)

        def fabrica(token: str) -> ApiFalsa:
            self.tokens.append(token)
            return api

        async def obter() -> ServicoChat | None:
            return ServicoChat(chat=self.chat, fabrica_api=fabrica) if servico else None

        config.setdefault("chat_token", SEGREDO)
        self.app = criar_app(
            settings=Settings(_env_file=None, **config),
            cliente=object(),  # type: ignore[arg-type]
            responder=lambda _m: None,  # type: ignore[arg-type,return-value]
            chat=obter,
        )
        self.http = TestClient(self.app)


def gastos() -> Montagem:
    return Montagem(
        modelo(chamar("gastos_por_periodo"), RESPOSTA),
        ApiFalsa({"gastos_por_periodo": [OK_GASTOS]}),
    )


def test_desligado_sem_chat_token():
    t = Montagem(modelo("x"), ApiFalsa(), chat_token="")
    assert t.http.post("/chat", json={"mensagem": "oi"}, headers=CABECALHOS).status_code == 503
    assert t.http.get(f"/chat/conversas/{CONVERSA}", headers=CABECALHOS).status_code == 503


@pytest.mark.parametrize(
    "cabecalhos",
    [{}, {"x-chat-token": "errado", "authorization": f"Bearer {TOKEN}"}],
)
def test_sem_o_segredo_da_api_e_401_antes_do_corpo(cabecalhos):
    t = gastos()
    assert t.http.post("/chat", json={}, headers=cabecalhos).status_code == 401


@pytest.mark.parametrize("authorization", [None, "Basic abc", "Bearer  "])
def test_sem_bearer_e_401(authorization):
    t = gastos()
    cabecalhos = {"x-chat-token": SEGREDO}
    if authorization is not None:
        cabecalhos["authorization"] = authorization
    assert t.http.post("/chat", json={"mensagem": "oi"}, headers=cabecalhos).status_code == 401


@pytest.mark.parametrize(
    "corpo",
    [
        {},
        {"mensagem": "oi", "retomada": {"aprovado": True}, "conversa_id": CONVERSA},
        {"retomada": {"aprovado": True}},  # retomada precisa da conversa
        {"mensagem": "   "},
        {"mensagem": "x" * 2001},
        {"mensagem": "oi", "conversa_id": "nao-e-uuid"},
        {"mensagem": "oi", "usuario_id": "u-outro"},  # o dono vem do token, nunca do corpo
    ],
)
def test_corpo_invalido_e_422(corpo):
    assert gastos().http.post("/chat", json=corpo, headers=CABECALHOS).status_code == 422


def test_token_delegado_recusado_pela_api_e_401():
    import httpx

    req = httpx.Request("GET", "/me")
    erro = httpx.HTTPStatusError("401", request=req, response=httpx.Response(401, request=req))
    t = Montagem(modelo("x"), ApiFalsa(me=erro))
    r = t.http.post("/chat", json={"mensagem": "oi"}, headers=CABECALHOS)
    assert r.status_code == 401 and t.api.fechada == 1


def test_api_fora_e_502():
    import httpx

    t = Montagem(modelo("x"), ApiFalsa(me=httpx.ConnectError("fora")))
    assert t.http.post("/chat", json={"mensagem": "oi"}, headers=CABECALHOS).status_code == 502


def test_grafo_indisponivel_e_503():
    t = Montagem(modelo("x"), ApiFalsa(), servico=False)
    assert t.http.post("/chat", json={"mensagem": "oi"}, headers=CABECALHOS).status_code == 503


def test_retomada_sem_confirmacao_pendente_e_409():
    t = gastos()
    corpo = {"conversa_id": CONVERSA, "retomada": {"aprovado": True}}
    r = t.http.post("/chat", json=corpo, headers=CABECALHOS)
    assert r.status_code == 409 and t.api.fechada == 1


def test_turno_em_sse_com_o_token_so_na_api():
    t = gastos()
    r = t.http.post(
        "/chat", json={"conversa_id": CONVERSA, "mensagem": "diesel?"}, headers=CABECALHOS
    )
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    assert r.headers["cache-control"] == "no-cache, no-transform"
    assert r.headers["x-accel-buffering"] == "no"
    quadros = ler_quadros(r.text)
    assert quadros[0] == ("start", {"conversationId": CONVERSA, "runId": "gerado-2"})
    assert quadros[-1][0] == "done" and quadros[-1][1]["status"] == "completed"
    assert ("artifact", {"toolCallId": "call-1", **GASTOS}) in quadros
    assert t.tokens == [TOKEN] and TOKEN not in r.text
    assert t.api.gets[0] == "/me" and t.api.fechada == 1


def test_sem_conversa_id_o_agente_gera_um():
    t = gastos()
    r = t.http.post("/chat", json={"mensagem": "diesel?"}, headers=CABECALHOS)
    conversa = ler_quadros(r.text)[0][1]["conversationId"]
    assert len(conversa) == 36 and conversa != CONVERSA


def test_retomada_pelo_botao_e_historico():
    t = Montagem(
        modelo(chamar("aprovar_checklists", {"placas": ["RQX1A23"]}), "Aprovado: RQX1A23."),
        ApiFalsa(semana=SEMANA),
    )
    r = t.http.post(
        "/chat", json={"conversa_id": CONVERSA, "mensagem": "aprova"}, headers=CABECALHOS
    )
    assert ler_quadros(r.text)[-1][1]["status"] == "interrupted"
    h = t.http.get(f"/chat/conversas/{CONVERSA}", headers=CABECALHOS).json()
    assert h["pendente"]["texto"].endswith("Confirma?")

    corpo = {"conversa_id": CONVERSA, "retomada": {"aprovado": True}}
    r = t.http.post("/chat", json=corpo, headers=CABECALHOS)
    assert ler_quadros(r.text)[-1][1]["status"] == "completed"
    assert [p for p, _ in t.api.posts] == ["/checklists/ck-1/aprovar"]
    h = t.http.get(f"/chat/conversas/{CONVERSA}", headers=CABECALHOS).json()
    assert h["conversa_id"] == CONVERSA and h["pendente"] is None
    assert [m["papel"] for m in h["mensagens"]] == ["usuario", "assistente"]


def test_historico_exige_uuid_e_fecha_a_api():
    t = gastos()
    assert t.http.get("/chat/conversas/x", headers=CABECALHOS).status_code == 422
    r = t.http.get(f"/chat/conversas/{CONVERSA}", headers=CABECALHOS)
    assert r.json() == {"conversa_id": CONVERSA, "mensagens": [], "pendente": None}
    assert t.api.fechada == 1


async def test_cliente_fecha_o_stream_e_o_run_para():
    """ASGI 2.4 (uvicorn): sem escutar o disconnect, o run seguiria até a próxima escrita."""
    comecou, cancelada = asyncio.Event(), asyncio.Event()

    class ApiLenta(ApiFalsa):
        async def chamar_ferramenta(self, nome, argumentos):
            comecou.set()
            try:
                await asyncio.sleep(30)
            except asyncio.CancelledError:
                cancelada.set()
                raise
            return OK_GASTOS

    m = modelo(chamar("gastos_por_periodo"), RESPOSTA)
    t = Montagem(m, ApiLenta())
    corpo = json.dumps({"conversa_id": CONVERSA, "mensagem": "diesel?"}).encode()
    escopo = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/chat",
        "raw_path": b"/chat",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"content-type", b"application/json"),
            *((k.encode(), v.encode()) for k, v in CABECALHOS.items()),
        ],
        "client": ("teste", 1),
        "server": ("teste", 80),
    }
    saiu = asyncio.Event()
    pedido = [{"type": "http.request", "body": corpo, "more_body": False}]

    async def receber():
        if pedido:
            return pedido.pop()
        await saiu.wait()
        return {"type": "http.disconnect"}

    enviados: list[dict] = []

    async def enviar(msg):
        enviados.append(msg)

    tarefa = asyncio.create_task(t.app(escopo, receber, enviar))
    await asyncio.wait_for(comecou.wait(), 5)
    saiu.set()  # o navegador fechou a aba
    await asyncio.wait_for(tarefa, 5)
    await asyncio.wait_for(cancelada.wait(), 5)
    corpo_enviado = b"".join(m.get("body", b"") for m in enviados).decode()
    assert enviados[0]["status"] == 200 and "event: start" in corpo_enviado
    assert "event: done" not in corpo_enviado
    assert len(m.recebidas) == 1 and t.api.fechada == 1


async def test_servico_padrao_sem_api_real_e_none():
    obter = obter_servico_padrao(Settings(_env_file=None, backend_modo="mock"))
    assert await obter() is None


async def test_servico_padrao_monta_uma_vez_sobre_o_agente(monkeypatch):
    import agent.core as core

    class AgenteFalso:
        modelo = modelo("x")
        checkpointer = None

    async def obter_agente():
        return AgenteFalso()

    monkeypatch.setattr(core, "obter_agente", obter_agente)
    settings = Settings(
        _env_file=None, backend_modo="api", backend_url="http://api", backend_token="t"
    )
    obter = obter_servico_padrao(settings)
    a, b = await obter(), await obter()
    assert a is b and a is not None
    api = a.fabrica_api("tok")
    assert api._headers == {"Authorization": "Bearer tok"}  # type: ignore[attr-defined]
    await api.aclose()  # type: ignore[attr-defined]
