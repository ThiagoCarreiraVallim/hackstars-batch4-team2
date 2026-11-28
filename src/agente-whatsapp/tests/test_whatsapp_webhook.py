import json
from pathlib import Path

import pytest

from agente_whatsapp.whatsapp.webhook import (
    extrair_numero,
    nome_evento,
    numero_permitido,
    parse_webhook,
    variantes_numero,
)

FIXTURES = Path(__file__).parent / "fixtures"


def carregar(nome: str) -> dict:
    return json.loads((FIXTURES / f"{nome}.json").read_text(encoding="utf-8"))


def unica(nome: str):
    itens = parse_webhook(carregar(nome))
    assert len(itens) == 1
    return itens[0].msg


def test_conversation():
    msg = unica("conversation")
    assert msg.numero == "5566999990001"
    assert msg.nome == "Condutor Simulado"
    assert msg.texto == "qual o km do caminhao ABC1D23?"
    assert msg.id_mensagem == "3EB0A1"
    assert msg.recebida_em.year == 2026
    assert msg.midia is None


def test_extended_text_com_timestamp_string():
    msg = unica("extended_text")
    assert msg.texto == "abasteci 120 litros"
    assert msg.recebida_em.timestamp() == 1795867201


def test_imagem_com_legenda():
    msg = unica("imagem")
    assert msg.texto == "foto do hodometro"
    assert msg.midia.tipo == "imagem"
    assert msg.midia.mimetype == "image/jpeg"
    assert msg.midia.legenda == "foto do hodometro"
    assert msg.midia.base64 is None


def test_audio():
    msg = unica("audio")
    assert msg.texto == ""
    assert msg.midia.tipo == "audio"


def test_documento_embrulhado():
    msg = unica("documento")
    assert msg.midia.tipo == "documento"
    assert msg.texto == "nota do posto"


def test_localizacao():
    msg = unica("localizacao")
    assert msg.midia.tipo == "localizacao"
    assert msg.midia.latitude == pytest.approx(-15.6014)
    assert msg.midia.longitude == pytest.approx(-56.0979)
    assert msg.texto == "Filial Cuiaba - Av. Simulada, 100"


def test_lid_usa_remote_jid_alt():
    assert unica("lid").numero == "5566999990002"


@pytest.mark.parametrize("nome", ["from_me", "grupo", "status", "connection_update"])
def test_ignorados(nome):
    assert parse_webhook(carregar(nome)) == []


def test_evento_em_maiusculas_e_lista():
    payload = carregar("conversation")
    payload["event"] = "MESSAGES_UPSERT"
    payload["data"] = [payload["data"], {"key": "invalido"}]
    assert nome_evento(payload) == "messages.upsert"
    assert len(parse_webhook(payload)) == 1


def test_data_com_messages():
    payload = carregar("conversation")
    payload["data"] = {"messages": [payload["data"]]}
    assert len(parse_webhook(payload)) == 1


def test_payload_invalido():
    assert parse_webhook(None) == []
    assert parse_webhook({"event": "messages.upsert", "data": {"key": {}, "message": {}}}) == []


def test_tipo_sem_conteudo_ignorado():
    payload = carregar("conversation")
    payload["data"]["message"] = {"reactionMessage": {"text": "👍"}}
    assert parse_webhook(payload) == []


def test_base64_no_webhook_e_timestamp_long():
    payload = carregar("imagem")
    payload["data"]["message"]["base64"] = "aGVsbG8="
    payload["data"]["messageTimestamp"] = {"low": 1795867202, "high": 0}
    msg = parse_webhook(payload)[0].msg
    assert msg.midia.base64 == "aGVsbG8="
    assert msg.recebida_em.timestamp() == 1795867202


def test_timestamp_invalido_usa_agora():
    payload = carregar("conversation")
    payload["data"]["messageTimestamp"] = None
    assert parse_webhook(payload)[0].msg.recebida_em.year >= 2026


def test_extrair_numero():
    assert extrair_numero({"remoteJid": "5566999990001:12@s.whatsapp.net"}) == "5566999990001"
    assert extrair_numero({"remoteJid": "1@lid", "senderPn": "5566999990003@s.whatsapp.net"}) == (
        "5566999990003"
    )
    assert extrair_numero({"remoteJid": "1@lid"}, {"senderPn": "5566999990004"}) == "5566999990004"
    assert extrair_numero({"remoteJid": "1@lid", "remoteJidAlt": "2@lid"}) is None
    assert extrair_numero({"remoteJid": None}) is None


def test_lid_sem_numero_ignorado():
    payload = carregar("lid")
    del payload["data"]["key"]["remoteJidAlt"]
    assert parse_webhook(payload) == []


def test_variantes_e_permitidos():
    assert variantes_numero("5566999990001") == {"5566999990001", "556699990001"}
    assert variantes_numero("556699990001") == {"556699990001", "5566999990001"}
    assert variantes_numero("14155550000") == {"14155550000"}
    assert numero_permitido("123", set())
    assert numero_permitido("556699990001", {"5566999990001"})
    assert not numero_permitido("5566999990009", {"5566999990001"})
