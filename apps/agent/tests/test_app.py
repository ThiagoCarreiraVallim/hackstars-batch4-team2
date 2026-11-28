import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import agent.app as modulo_app
from agent.app import criar_app
from agent.config import Settings

FIXTURES = Path(__file__).parent / "fixtures"


def carregar(nome: str) -> dict:
    return json.loads((FIXTURES / f"{nome}.json").read_text(encoding="utf-8"))


class ClienteFalso:
    def __init__(self) -> None:
        self.textos: list[tuple[str, str]] = []

    async def enviar_texto(self, numero, texto, delay_ms=0):
        self.textos.append((numero, texto))

    async def enviar_presenca(self, numero):
        return None

    async def baixar_midia_base64(self, mensagem):
        return {"base64": "aGk="}


def montar(**config):
    cliente = ClienteFalso()
    recebidas = []

    async def responder(msg):
        recebidas.append(msg)
        return f"eco: {msg.texto}"

    config.setdefault("agente_ambiente", "producao")  # sem allowlist: aceita todos
    app = criar_app(settings=Settings(**config), cliente=cliente, responder=responder)
    return TestClient(app), cliente, recebidas


def test_saude():
    http, _, _ = montar()
    assert http.get("/saude").json() == {
        "status": "ok",
        "ambiente": "producao",
        "numeros_aceitos": "todos",
    }


def test_fluxo_completo_e_dedupe():
    http, cliente, recebidas = montar()
    r = http.post("/webhook/evolution", json=carregar("conversation"))
    assert r.status_code == 200
    assert r.json() == {"aceitas": 1, "ignoradas": 0}
    assert cliente.textos == [("5566999990001", "eco: qual o km do caminhao ABC1D23?")]
    r = http.post("/webhook/evolution", json=carregar("conversation"))
    assert r.json() == {"aceitas": 0, "ignoradas": 1}
    assert len(recebidas) == 1


def test_by_events_e_ignorados():
    http, cliente, _ = montar()
    for nome in ("from_me", "grupo", "status", "connection_update"):
        r = http.post("/webhook/evolution/messages-upsert", json=carregar(nome))
        assert r.json() == {"aceitas": 0, "ignoradas": 0}
    assert cliente.textos == []


def test_midia_chega_com_base64():
    http, _, recebidas = montar()
    http.post("/webhook/evolution", json=carregar("imagem"))
    assert recebidas[0].midia.base64 == "aGk="


@pytest.mark.parametrize(
    ("headers", "params", "status"),
    [
        ({}, {}, 401),
        ({"x-webhook-token": "errado"}, {}, 401),
        ({"x-webhook-token": "segredo"}, {}, 200),
        ({}, {"token": "segredo"}, 200),
    ],
)
def test_token(headers, params, status):
    http, _, _ = montar(webhook_token="segredo")
    r = http.post(
        "/webhook/evolution", json=carregar("conversation"), headers=headers, params=params
    )
    assert r.status_code == status


def test_allowlist():
    http, cliente, _ = montar(numeros_permitidos="5566999990002")
    r = http.post("/webhook/evolution", json=carregar("conversation"))
    assert r.json() == {"aceitas": 0, "ignoradas": 1}
    r = http.post("/webhook/evolution", json=carregar("lid"))
    assert r.json() == {"aceitas": 1, "ignoradas": 0}
    assert [n for n, _ in cliente.textos] == ["5566999990002"]


def test_json_invalido():
    http, _, _ = montar()
    r = http.post("/webhook/evolution", content=b"nao json", headers={"content-type": "text"})
    assert r.status_code == 400


def test_app_padrao_e_lifespan(monkeypatch):
    monkeypatch.setattr(modulo_app, "get_settings", lambda: Settings())
    app = modulo_app.app
    assert app is modulo_app.app
    with TestClient(app) as http:
        assert http.get("/saude").status_code == 200
    with pytest.raises(AttributeError):
        _ = modulo_app.nao_existe


async def test_responder_padrao_chama_agente(monkeypatch):
    import agent.core as agente

    async def falso(msg):
        return "do agente"

    monkeypatch.setattr(agente, "responder", falso)
    assert await modulo_app._responder_padrao(None) == "do agente"


def test_cliente_evolution_real_fecha_no_lifespan():
    app = criar_app(settings=Settings())
    with TestClient(app) as http:
        assert http.get("/saude").status_code == 200


def _evento(numero: str, id_: str) -> dict:
    return {
        "event": "messages.upsert",
        "instance": "frota",
        "data": {
            "key": {"remoteJid": f"{numero}@s.whatsapp.net", "fromMe": False, "id": id_},
            "pushName": "Teste",
            "message": {"conversation": "oi"},
            "messageTimestamp": 1764331200,
        },
    }


def test_ambiente_teste_so_responde_aos_numeros_de_teste():
    http, _, recebidas = montar(agente_ambiente="teste", mock_telefones="5565988887777=p-thiago")
    saude = http.get("/saude").json()
    assert saude["ambiente"] == "teste" and saude["numeros_aceitos"] == 7  # 1 real + 6 do mock
    r1 = http.post("/webhook/evolution", json=_evento("5565988887777", "t1")).json()
    r2 = http.post("/webhook/evolution", json=_evento("5511912345678", "t2")).json()
    r3 = http.post("/webhook/evolution", json=_evento("5566999990004", "t3")).json()
    assert (r1["aceitas"], r2["aceitas"], r3["aceitas"]) == (1, 0, 1)
    assert {m.numero for m in recebidas} == {"5565988887777", "5566999990004"}


def test_producao_com_allowlist():
    http, _, recebidas = montar(numeros_permitidos="5565988887777")
    assert http.get("/saude").json()["numeros_aceitos"] == 1
    assert (
        http.post("/webhook/evolution", json=_evento("5511912345678", "p1")).json()["aceitas"] == 0
    )


def test_configurar_logs_e_app_sob_demanda(monkeypatch):
    import logging

    import agent.app as modulo

    monkeypatch.setenv("LOG_LEVEL", "debug")
    monkeypatch.setattr(modulo, "criar_app", lambda: "app-criado")
    monkeypatch.delattr(modulo, "app", raising=False)
    assert modulo.app == "app-criado"
    assert logging.getLogger("httpx").level == logging.WARNING
    with pytest.raises(AttributeError):
        modulo.nao_existe  # noqa: B018
