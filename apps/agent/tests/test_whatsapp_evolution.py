import json

import httpx
import pytest
import respx

from agent.config import Settings
from agent.whatsapp.evolution import EvolutionClient, EvolutionError

BASE = "http://evolution.test"


@pytest.fixture
async def cliente():
    c = EvolutionClient(BASE, "chave-teste", "frota")
    yield c
    await c.fechar()


def corpo(rota) -> dict:
    return json.loads(rota.calls.last.request.content)


@respx.mock
async def test_enviar_texto(cliente):
    rota = respx.post(f"{BASE}/message/sendText/frota").mock(
        return_value=httpx.Response(201, json={"key": {"id": "x"}})
    )
    assert await cliente.enviar_texto("5566999990001", "oi") == {"key": {"id": "x"}}
    assert rota.calls.last.request.headers["apikey"] == "chave-teste"
    assert corpo(rota) == {"number": "5566999990001", "text": "oi"}


@respx.mock
async def test_enviar_midia_documento_e_imagem(cliente):
    rota = respx.post(f"{BASE}/message/sendMedia/frota").mock(
        return_value=httpx.Response(201, json={"key": {"id": "m"}})
    )
    url = "https://bucket.s3.test/relatorios/u1/a.xlsx?X-Amz-Signature=1"
    await cliente.enviar_midia(
        "5566999990001",
        mediatype="document",
        mimetype="application/pdf",
        media=url,
        nome="relatorio-gastos-2026-10.pdf",
        legenda="*Relatório de gastos*",
    )
    assert corpo(rota) == {
        "number": "5566999990001",
        "mediatype": "document",
        "mimetype": "application/pdf",
        "media": url,
        "fileName": "relatorio-gastos-2026-10.pdf",
        "caption": "*Relatório de gastos*",
    }
    await cliente.enviar_midia(
        "5566999990001", mediatype="image", mimetype="image/png", media=url, nome="g.png"
    )
    assert "caption" not in corpo(rota)
    assert corpo(rota)["mediatype"] == "image"


@respx.mock
async def test_presenca(cliente):
    rota = respx.post(f"{BASE}/chat/sendPresence/frota").mock(return_value=httpx.Response(201))
    assert await cliente.enviar_presenca("5566999990001") == {}
    assert corpo(rota) == {"number": "5566999990001", "presence": "composing", "delay": 1200}


@respx.mock
async def test_baixar_midia(cliente):
    rota = respx.post(f"{BASE}/chat/getBase64FromMediaMessage/frota").mock(
        return_value=httpx.Response(201, json={"base64": "aGk=", "mimetype": "image/jpeg"})
    )
    dados = await cliente.baixar_midia_base64({"key": {"id": "3EB0"}})
    assert dados["base64"] == "aGk="
    assert corpo(rota) == {"message": {"key": {"id": "3EB0"}}, "convertToMp4": False}


@respx.mock
async def test_configurar_webhook(cliente):
    rota = respx.post(f"{BASE}/webhook/set/frota").mock(return_value=httpx.Response(201, json={}))
    await cliente.configurar_webhook("http://agente:8000/webhook/evolution", headers={"a": "b"})
    assert corpo(rota) == {
        "webhook": {
            "enabled": True,
            "url": "http://agente:8000/webhook/evolution",
            "byEvents": False,
            "base64": False,
            "events": ["MESSAGES_UPSERT"],
            "headers": {"a": "b"},
        }
    }


@respx.mock
async def test_instancia_e_conexao(cliente):
    criar = respx.post(f"{BASE}/instance/create").mock(
        return_value=httpx.Response(201, json={"qrcode": {"code": "2@abc"}})
    )
    respx.get(f"{BASE}/instance/connect/frota", params={"number": "5566999990001"}).mock(
        return_value=httpx.Response(200, json={"pairingCode": "ABCD1234"})
    )
    respx.get(f"{BASE}/instance/connectionState/frota").mock(
        return_value=httpx.Response(200, json={"instance": {"state": "open"}})
    )
    assert (await cliente.criar_instancia())["qrcode"]["code"] == "2@abc"
    assert corpo(criar)["instanceName"] == "frota"
    assert (await cliente.conectar("5566999990001"))["pairingCode"] == "ABCD1234"
    assert (await cliente.estado_conexao())["instance"]["state"] == "open"


@respx.mock
async def test_erro_http(cliente):
    respx.post(f"{BASE}/message/sendText/frota").mock(
        return_value=httpx.Response(400, json={"message": "numero invalido"})
    )
    with pytest.raises(EvolutionError) as erro:
        await cliente.enviar_texto("1", "oi")
    assert erro.value.status == 400


async def test_from_settings():
    c = EvolutionClient.from_settings(
        Settings(evolution_api_url="http://x:8080/", evolution_api_key="k", evolution_instance="i")
    )
    assert c.instancia == "i"
    await c.fechar()


@respx.mock
async def test_enviar_texto_com_digitando(cliente):
    rota = respx.post(f"{BASE}/message/sendText/frota").mock(return_value=httpx.Response(201))
    await cliente.enviar_texto("5566999990001", "oi", delay_ms=900)
    assert corpo(rota) == {"number": "5566999990001", "text": "oi", "delay": 900}
