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


# --- POST /notificacoes (C1) ---

TOKEN_C1 = "token-c1-teste"
PRAZO_C1 = "2025-12-05T21:00:00.000Z"  # sexta, 17:00 em Cuiabá
URL_PG_TESTE = __import__("os").environ.get("CHECKPOINT_DB_URL_TESTE", "")


def _aviso(id_evento, telefone, pessoa_id, tipo="checklist_lembrete", **dados):
    return {
        "id_evento": id_evento,
        "tipo": tipo,
        "pessoa_id": pessoa_id,
        "telefone": "+" + telefone,
        "dados": dados or {"placa": "RQX1A23", "prazo": PRAZO_C1},
    }


LOTE_C1 = [
    _aviso("checklist_lembrete:v-hilux:2025-12-05:p-joao", "5566999990001", "p-joao"),
    _aviso(
        "checklist_em_aprovacao:chk-1:p-ana",
        "5566999990010",
        "p-ana",
        tipo="checklist_em_aprovacao",
        placa="RQX1A23",
        prazo=PRAZO_C1,
        aprovacao_ate="2025-12-05T22:10:00.000Z",
    ),
    _aviso(
        "checklist_foto_reprovada:chk-1:f1,f2",
        "5566999990001",
        "p-joao",
        tipo="checklist_foto_reprovada",
        placa="RQX1A23",
        checklist_id="chk-1",
        posicoes=["traseira", "painel_hodometro"],
    ),
]


def montar_c1(registro=None, **config):
    from apoio_agente import HOJE, modelo

    from agent.backend.mock import MockBackend
    from agent.core import Agente
    from agent.notificacoes import processar_notificacoes
    from agent.notificacoes_registro import RegistroMemoria

    cliente = ClienteFalso()
    agente = Agente(backend=MockBackend(), modelo=modelo(), hoje=lambda: HOJE)

    async def obter():
        return agente

    async def notificacoes(itens, cli, reg):
        await processar_notificacoes(itens, cli, reg, obter)

    config.setdefault("agente_ambiente", "producao")
    config.setdefault("notificacao_token", TOKEN_C1)
    app = criar_app(
        settings=Settings(**config),
        cliente=cliente,
        responder=lambda msg: None,
        notificacoes=notificacoes,
        registro=registro or RegistroMemoria(),
    )
    return TestClient(app), cliente


def _post_c1(http, itens, token=TOKEN_C1):
    return http.post("/notificacoes", json={"itens": itens}, headers={"x-notificacao-token": token})


def test_c1_desligado_e_token():
    http, _ = montar_c1(notificacao_token="")
    r = _post_c1(http, LOTE_C1)
    assert (r.status_code, r.json()) == (503, {"detail": "notificacoes desligadas"})
    http, _ = montar_c1()
    assert _post_c1(http, LOTE_C1, token="errado").status_code == 401
    r = http.post("/notificacoes", json={"itens": []})
    assert (r.status_code, r.json()) == (401, {"detail": "token invalido"})


@pytest.mark.parametrize(
    "itens",
    [
        [],
        [_aviso("e1", "5566999990001", "p-joao", tipo="outro")],
        [_aviso("e1", "5566999990001", "p-joao", placa="XX", prazo=PRAZO_C1)],
        [_aviso("e1", "5566999990001", "p-joao", placa="RQX1A23", prazo="2025-12-05T17:00:00")],
    ],
)
def test_c1_corpo_invalido(itens):
    http, cliente = montar_c1()
    assert _post_c1(http, itens).status_code == 422
    assert cliente.textos == []


def test_c1_lote_envia_e_nao_repete():
    http, cliente = montar_c1()
    r = _post_c1(http, LOTE_C1)
    assert (r.status_code, r.json()) == (200, {"aceitos": 3, "ignorados": 0})
    assert [n for n, _ in cliente.textos] == ["5566999990001", "5566999990010", "5566999990001"]
    lembrete, aprovacao, foto = (t for _, t in cliente.textos)
    assert lembrete.startswith("Olá, João. O checklist semanal do veículo *RQX1A23* vence")
    assert "*sexta, 05/12 às 17:00*" in lembrete
    assert "A aprovação automática acontece às *18:10*" in aprovacao
    assert foto.startswith("As fotos da traseira e do painel do checklist do veículo *RQX1A23*")
    r = _post_c1(http, LOTE_C1)
    assert r.json() == {"aceitos": 0, "ignorados": 3}
    assert len(cliente.textos) == 3


def test_c1_repetido_no_lote_e_fora_da_lista():
    http, cliente = montar_c1(numeros_permitidos="5566999990001")
    lote = [LOTE_C1[0], LOTE_C1[0], LOTE_C1[1]]  # o 1 repete; a Ana está fora da lista
    assert _post_c1(http, lote).json() == {"aceitos": 1, "ignorados": 2}
    assert len(cliente.textos) == 1


def test_c1_registro_padrao_em_memoria():
    cliente = ClienteFalso()
    app = criar_app(
        settings=Settings(agente_ambiente="producao", notificacao_token=TOKEN_C1),
        cliente=cliente,
        responder=lambda msg: None,
        notificacoes=_sem_envio,
    )
    with TestClient(app) as http:
        assert _post_c1(http, LOTE_C1[:1]).json() == {"aceitos": 1, "ignorados": 0}
        assert _post_c1(http, LOTE_C1[:1]).json() == {"aceitos": 0, "ignorados": 1}


async def _sem_envio(itens, cliente, registro):
    return None


@pytest.mark.skipif(not URL_PG_TESTE, reason="CHECKPOINT_DB_URL_TESTE não definida")
def test_c1_idempotencia_sobrevive_a_novo_app():
    import uuid

    lote = [dict(i, id_evento=f"{i['id_evento']}:{uuid.uuid4()}") for i in LOTE_C1]
    vistos = []
    for esperado in ({"aceitos": 3, "ignorados": 0}, {"aceitos": 0, "ignorados": 3}):
        cliente = ClienteFalso()
        app = criar_app(
            settings=Settings(
                agente_ambiente="producao",
                notificacao_token=TOKEN_C1,
                checkpoint_db_url=URL_PG_TESTE,
            ),
            cliente=cliente,
            responder=lambda msg: None,
            notificacoes=_sem_envio,
        )
        with TestClient(app) as http:  # o lifespan fecha o pool do registro
            vistos.append(_post_c1(http, lote).json())
            assert vistos[-1] == esperado
