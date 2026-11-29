"""Idempotência dos avisos: memória e Postgres (este só com CHECKPOINT_DB_URL_TESTE)."""

import os
import uuid

import pytest

from agent.config import Settings
from agent.notificacoes_registro import RegistroMemoria, RegistroPostgres, criar_registro

URL_TESTE = os.environ.get("CHECKPOINT_DB_URL_TESTE", "")


async def _ciclo(registro, id_evento):
    assert await registro.reservar(id_evento, "checklist_lembrete") is True
    assert await registro.reservar(id_evento, "checklist_lembrete") is False
    await registro.liberar(id_evento)  # envio falhou: pode reservar de novo
    assert await registro.reservar(id_evento, "checklist_lembrete") is True
    await registro.marcar_enviada(id_evento)
    await registro.liberar(id_evento)  # já enviado: liberar não apaga
    assert await registro.reservar(id_evento, "checklist_lembrete") is False


async def test_memoria():
    registro = await criar_registro(Settings(checkpoint_db_url=""))
    assert isinstance(registro, RegistroMemoria)
    await _ciclo(registro, "checklist_lembrete:v1:2025-12-05:p1")
    await registro.fechar()


async def test_memoria_liberar_depois_de_enviado():
    registro = RegistroMemoria()
    await registro.reservar("e1", "checklist_liberado")
    await registro.marcar_enviada("e1")
    assert registro.eventos["e1"][1] is not None
    await registro.marcar_enviada("nao-existe")


@pytest.mark.skipif(not URL_TESTE, reason="CHECKPOINT_DB_URL_TESTE não definida")
async def test_postgres_sobrevive_a_nova_conexao():
    id_evento = f"teste:{uuid.uuid4()}"
    registro = await criar_registro(Settings(checkpoint_db_url=URL_TESTE))
    assert isinstance(registro, RegistroPostgres)
    try:
        await _ciclo(registro, id_evento)
    finally:
        await registro.fechar()
    outro = await RegistroPostgres.conectar(URL_TESTE)
    try:
        assert await outro.reservar(id_evento, "checklist_lembrete") is False
    finally:
        await outro.fechar()
