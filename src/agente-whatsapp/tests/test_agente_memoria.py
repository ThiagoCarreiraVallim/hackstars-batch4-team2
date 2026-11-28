"""Memória da conversa: histórico e registro pendente sobrevivem a um reinício.

O teste com Postgres real só roda com CHECKPOINT_DB_URL_TESTE definida (o CI sobe um
Postgres de serviço); sem ela, o mesmo fluxo roda com um MemorySaver compartilhado.
"""

import os

import pytest
from apoio_agente import HOJE, JOAO, chamar, mensagem, modelo
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.memory import MemorySaver

import agente_whatsapp.agente as agente_mod
from agente_whatsapp.agente import Agente, encerrar, obter_agente
from agente_whatsapp.agente.memoria import criar_checkpointer
from agente_whatsapp.backend.mock import MockBackend
from agente_whatsapp.config import Settings

URL_TESTE = os.environ.get("CHECKPOINT_DB_URL_TESTE", "")


async def _reinicio_preserva_conversa(checkpointer_1, checkpointer_2, thread_sufixo=""):
    backend = MockBackend()
    numero = JOAO
    m1 = modelo(chamar("registrar_km", {"km": 48300}), "Registrar *48.300 km*. Confirma?")
    ag1 = Agente(backend=backend, modelo=m1, checkpointer=checkpointer_1, hoje=lambda: HOJE)
    r1 = await ag1.responder(mensagem(numero, f"km 48300{thread_sufixo}", f"p1{thread_sufixo}"))
    assert "Confirma?" in r1 and backend.registros_km == []

    # "reinício": outro Agente, sem nada em memória, lendo o mesmo banco
    m2 = modelo(chamar("confirmar_registro", id_="call-2"), "Pronto, km registrado.")
    ag2 = Agente(backend=backend, modelo=m2, checkpointer=checkpointer_2, hoje=lambda: HOJE)
    r2 = await ag2.responder(mensagem(numero, "sim", f"p2{thread_sufixo}"))
    assert r2 == "Pronto, km registrado."
    assert backend.registros_km[0].km == 48300
    # o modelo do 2º processo recebeu o histórico da conversa anterior
    humanas = [x.content for x in m2.recebidas[0] if isinstance(x, HumanMessage)]
    assert f"km 48300{thread_sufixo}" in humanas and "sim" in humanas
    # e o pendente foi limpo no checkpoint depois de gravar
    snap = await ag2.grafo.aget_state({"configurable": {"thread_id": numero}})
    assert snap.values.get("pendente") is None


async def test_reinicio_com_memoria_compartilhada():
    saver = MemorySaver()
    await _reinicio_preserva_conversa(saver, saver)


async def test_sem_url_usa_memoria_local():
    saver, fechar = await criar_checkpointer(Settings())
    assert isinstance(saver, MemorySaver)
    await fechar()


async def test_obter_agente_cria_uma_vez_e_encerra(monkeypatch):
    agente_mod.configurar(None)
    monkeypatch.setattr(agente_mod, "get_settings", lambda: Settings(openrouter_api_key="sk-teste"))
    a = await obter_agente()
    assert a is await obter_agente()
    assert isinstance(a.backend, MockBackend)
    await encerrar()
    await encerrar()  # sem agente: não faz nada
    assert agente_mod._agente is None


@pytest.mark.skipif(not URL_TESTE, reason="CHECKPOINT_DB_URL_TESTE não definida")
async def test_reinicio_com_postgres():
    s = Settings(checkpoint_db_url=URL_TESTE, checkpoint_db_pool=2)
    saver1, fechar1 = await criar_checkpointer(s)
    saver2, fechar2 = await criar_checkpointer(s)
    try:
        # limpa a thread do teste para poder rodar de novo no mesmo banco
        await saver1.adelete_thread(JOAO)
        await _reinicio_preserva_conversa(saver1, saver2)
    finally:
        await fechar1()
        await fechar2()


@pytest.mark.skipif(not URL_TESTE, reason="CHECKPOINT_DB_URL_TESTE não definida")
async def test_agente_criar_com_postgres():
    s = Settings(openrouter_api_key="sk-teste", checkpoint_db_url=URL_TESTE)
    ag = await Agente.criar(s)
    assert type(ag.grafo.checkpointer).__name__ == "AsyncPostgresSaver"
    await ag.fechar()
    await ag.fechar()
