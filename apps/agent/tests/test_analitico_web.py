"""Chat web (#105) sobre o grafo analítico: canal web, turnos em SSE, retomada, isolamento por
pessoa, conversa fria, cancelamento e o mesmo grafo servindo WhatsApp e web."""

from __future__ import annotations

import asyncio
import os
import uuid
from typing import Any

import httpx
import pytest
from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import MemorySaver

from agent.analitico import CanalWeb, CanalWhatsApp, ChatWeb, ResponderAnalitico, construir_grafo
from agent.analitico.api import PerfilDelegado, ResultadoMcp
from agent.analitico.canal import Canal
from agent.analitico.grafo import NAO_GRAVEI, RECUSADA
from agent.analitico.web import (
    IdentidadeIndisponivel,
    SemConfirmacaoPendente,
    SemIdentidade,
    perfil_da_sessao,
    thread_web,
)
from agent.backend.modelos import IdentidadeAgente
from agent.config import Settings
from agent.core.memoria import criar_checkpointer
from tests.apoio_agente import chamar, mensagem, modelo
from tests.apoio_analitico import (
    DIRETORIA,
    GASTOS,
    GESTORA,
    GRAFICO_PNG,
    HOJE,
    RELATORIO_XLSX,
    TOKEN,
    ApiFalsa,
    DelegadorFalso,
    EvolutionFalsa,
    chat_web,
    ferramenta,
    ids_fixos,
    sessao,
    turno,
)
from tests.test_analitico_grafo import SEMANA

URL_TESTE = os.environ.get("CHECKPOINT_DB_URL_TESTE", "")
OK_GASTOS = ResultadoMcp(texto="Diesel em outubro: R$ 12.345,67.", artefato=GASTOS)
RESPOSTA = "Em outubro, o diesel custou R$ 12.345,67."
ARQUIVO = {
    "kind": "file",
    "title": "Abastecimentos de outubro",
    "url": "https://arquivos.exemplo/abastecimentos.xlsx",
    "name": "abastecimentos.xlsx",
    "mimetype": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def nomes(quadros: list[tuple[str, Any]]) -> list[str]:
    return [n for n, _ in quadros]


def dados(quadros: list[tuple[str, Any]], nome: str) -> list[Any]:
    return [d for n, d in quadros if n == nome]


# --- canal web --------------------------------------------------------------------------


async def test_canal_web_implementa_o_canal_sem_formatar():
    canal: Canal = CanalWeb()
    assert canal.nome == "web" and canal.limite == 1500
    assert canal.renderizar_resposta("**R$ 1,00**", [GASTOS], parcial=True) == "**R$ 1,00**"
    assert canal.pedir_confirmacao([{"resumo": "Aprovar RQX1A23"}]) == "Aprovar RQX1A23. Confirma?"
    duas = canal.pedir_confirmacao([{"titulo": "A"}, {"ferramenta": "b"}])
    assert duas == "Confirma estas ações?\n- A\n- b"
    # sem anexo na web: o arquivo vai como evento `artifact`
    assert await canal.enviar_arquivo("u-ana", ARQUIVO) is False


def test_arquivo_vira_artefato_file():
    evento = CanalWeb().artefato("c1", ARQUIVO)
    assert evento.nome == "artifact" and evento.dados == {"toolCallId": "c1", **ARQUIVO}


# --- identidade pelo token delegado -----------------------------------------------------


async def test_perfil_vem_do_me_da_api():
    perfil = await perfil_da_sessao(ApiFalsa())
    assert perfil == GESTORA


def _erro_http(status: int) -> httpx.HTTPStatusError:
    req = httpx.Request("GET", "/me")
    return httpx.HTTPStatusError(str(status), request=req, response=httpx.Response(status))


@pytest.mark.parametrize(
    ("me", "erro"),
    [
        (_erro_http(401), SemIdentidade),
        (_erro_http(500), IdentidadeIndisponivel),
        (httpx.ConnectError("fora"), IdentidadeIndisponivel),
        ({"tipo": 1}, IdentidadeIndisponivel),
        ({**sessao(GESTORA), "delegado": False}, SemIdentidade),  # sessão do Logto direto
        ({**sessao(GESTORA), "tipo": "servico", "usuario_id": None}, SemIdentidade),
    ],
)
async def test_identidade_recusada(me, erro):
    with pytest.raises(erro):
        await perfil_da_sessao(ApiFalsa(me=me))


def test_thread_tem_o_dono_na_frente():
    assert thread_web("u-ana", "c1") == "analitico:web:u-ana:c1"


# --- um turno ---------------------------------------------------------------------------


async def test_turno_com_ferramenta_artefato_texto_e_done():
    m = modelo(chamar("gastos_por_periodo", {"de": "2026-10-01"}), RESPOSTA)
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    quadros = await turno(chat_web(m), api, "quanto de diesel em outubro?")

    assert nomes(quadros)[0] == "start" and nomes(quadros)[-1] == "done"
    assert dados(quadros, "start") == [{"conversationId": "c1", "runId": "gerado-2"}]
    [artefato] = dados(quadros, "artifact")
    assert artefato == {"toolCallId": "call-1", **GASTOS}
    # o resultado da ferramenta vai sem o artefato (ele tem evento próprio)
    tool = next(
        m for d in dados(quadros, "updates") for m in d.get("ferramentas", {}).get("messages", [])
    )
    assert tool["tool_call_id"] == "call-1" and "artifact" not in tool
    [texto] = dados(quadros, "messages")
    assert texto[0]["content"] == RESPOSTA and texto[1] == {"langgraph_node": "agente"}
    assert dados(quadros, "validation") == [{"ok": True, "issues": []}]
    [completa] = dados(quadros, "messages/complete")
    assert completa[0]["content"] == RESPOSTA
    [fim] = dados(quadros, "done")
    assert fim["status"] == "completed" and fim["ferramentas"] == ["gastos_por_periodo"]
    assert fim["ttftMs"] <= fim["durationMs"]
    # o estado do grafo não vai para o fio
    assert all("hidratar" not in d and "catalogo" not in str(d) for d in dados(quadros, "updates"))
    assert TOKEN not in str(quadros) and api.chamadas == [
        ("gastos_por_periodo", {"de": "2026-10-01"})
    ]


async def test_planejador_e_validacao_que_reprova_viram_eventos():
    m = modelo(
        AIMessage(content='{"passos": ["Ler o gasto", "Comparar filiais"]}'),
        chamar("gastos_por_periodo"),
        "O diesel custou R$ 99.999,00.",  # número inventado: o validar reprova
        RESPOSTA,
    )
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    quadros = await turno(chat_web(m, planejar=True), api, "compare as filiais")
    [plano] = dados(quadros, "plan")
    assert [p["title"] for p in plano["steps"]] == ["Ler o gasto", "Comparar filiais"]
    assert dados(quadros, "validation") == [
        {"ok": False, "issues": ["R$ 99.999,00"]},
        {"ok": True, "issues": []},
    ]
    # a resposta reprovada sai como remove; a final é a corrigida
    removidas = [
        m for d in dados(quadros, "updates") for m in d.get("validar", {}).get("messages", [])
    ]
    assert [m["type"] for m in removidas] == ["remove"]
    assert dados(quadros, "messages/complete")[0][0]["content"] == RESPOSTA
    # o JSON do planejador não aparece como texto
    assert all("passos" not in d[0].get("content", "") for d in dados(quadros, "messages"))


async def test_ferramenta_de_arquivo_vira_artefato_file():
    m = modelo(chamar("planilha_abastecimentos"), "Aqui está a planilha de outubro.")
    api = ApiFalsa(
        {"planilha_abastecimentos": [ResultadoMcp(texto="Planilha pronta.", artefato=ARQUIVO)]},
        catalogo=[*ApiFalsa().catalogo, ferramenta("planilha_abastecimentos")],
    )
    quadros = await turno(chat_web(m), api, "me manda a planilha")
    assert dados(quadros, "artifact") == [{"toolCallId": "call-1", **ARQUIVO}]


async def test_relatorio_e_grafico_no_whatsapp_vao_como_anexo_e_na_web_como_artifact():
    """#102 × #105: o mesmo grafo; o WhatsApp manda o `file` por `sendMedia`, a web só
    emite o evento `artifact` (`kind: file`), sem anexo."""
    resposta = "Gastos de outubro em planilha e gráfico."
    m = modelo(
        chamar("gerar_relatorio"),
        chamar("gerar_grafico", id_="call-2"),
        resposta,
        chamar("gerar_relatorio"),
        chamar("gerar_grafico", id_="call-2"),
        resposta,
    )
    grafo = construir_grafo(m, MemorySaver())
    arquivos = {
        "gerar_relatorio": [ResultadoMcp(texto="Relatório pronto.", artefato=RELATORIO_XLSX)] * 2,
        "gerar_grafico": [ResultadoMcp(texto="Gráfico pronto.", artefato=GRAFICO_PNG)] * 2,
    }
    catalogo = [*ApiFalsa().catalogo, ferramenta("gerar_relatorio"), ferramenta("gerar_grafico")]
    api = ApiFalsa(arquivos, catalogo=catalogo)
    evolution = EvolutionFalsa()

    zap = ResponderAnalitico(
        grafo,
        DelegadorFalso(),
        lambda _t: api,
        CanalWhatsApp(enviador=evolution),
        hoje=lambda: HOJE,
    )
    ana = IdentidadeAgente(tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"])
    texto = (await zap(ana, mensagem("5566", "gastos em planilha e gráfico", "q1"))).texto
    assert [x["mediatype"] for x in evolution.midias] == ["document", "image"]
    assert "X-Amz-Signature" not in texto  # o anexo foi: sem link no texto

    web = ChatWeb(grafo, hoje=lambda: HOJE, novo_id=ids_fixos())
    quadros = await turno(web, api, "gastos em planilha e gráfico")
    assert dados(quadros, "artifact") == [
        {"toolCallId": "call-1", **RELATORIO_XLSX},
        {"toolCallId": "call-2", **GRAFICO_PNG},
    ]
    assert len(evolution.midias) == 2  # a web não chama `sendMedia`
    assert dados(quadros, "messages/complete")[0][0]["content"] == resposta


# --- confirmação: interrupt, botão e texto ----------------------------------------------


async def test_confirmacao_vira_interrupt_e_o_botao_retoma():
    m = modelo(chamar("aprovar_checklists", {"placas": ["RQX1A23"]}), "Aprovado: RQX1A23.")
    api = ApiFalsa(semana=SEMANA)
    chat = chat_web(m)
    quadros = await turno(chat, api, "aprova a RQX1A23")
    [pausa] = [d["__interrupt__"] for d in dados(quadros, "updates") if "__interrupt__" in d]
    assert pausa[0]["value"]["tipo"] == "confirmacao"
    assert pausa[0]["value"]["texto"] == (
        "Aprovar o checklist de RQX1A23 (o veículo é liberado na hora). Confirma?"
    )
    assert dados(quadros, "done")[0]["status"] == "interrupted"
    assert "messages/complete" not in nomes(quadros) and api.posts == []

    historico = await chat.historico("u-ana", "c1")
    assert historico["pendente"]["acoes"][0]["ferramenta"] == "aprovar_checklists"

    feito = await turno(chat, api, aprovado=True)
    assert api.posts == [
        ("/checklists/ck-1/aprovar", {"origem": "web", "id_mensagem": "web:gerado-3:0"})
    ]
    assert dados(feito, "done")[0] == {**dados(feito, "done")[0], "status": "completed"}
    assert dados(feito, "done")[0]["ferramentas"] == ["aprovar_checklists"]
    assert (await chat.historico("u-ana", "c1"))["pendente"] is None


async def test_botao_nao_recusa_sem_gravar():
    m = modelo(chamar("aprovar_checklists"), "Tudo bem, nada foi aprovado.")
    api = ApiFalsa(semana=SEMANA)
    chat = chat_web(m)
    await turno(chat, api, "aprova tudo")
    quadros = await turno(chat, api, aprovado=False)
    tools = [m for d in dados(quadros, "updates") for m in d.get("portao", {}).get("messages", [])]
    assert [t["content"] for t in tools] == [RECUSADA] and api.posts == []
    assert dados(quadros, "messages/complete")[0][0]["content"] == "Tudo bem, nada foi aprovado."


async def test_retomada_sem_confirmacao_pendente_e_recusada():
    with pytest.raises(SemConfirmacaoPendente):
        await chat_web(modelo("x")).entradas("u-ana", "c1", None, True)


async def test_mensagem_com_confirmacao_pendente_muda_de_assunto():
    m = modelo(chamar("aprovar_checklists"), chamar("gastos_por_periodo", id_="g"), RESPOSTA)
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]}, semana=SEMANA)
    chat = chat_web(m)
    await turno(chat, api, "aprova tudo")
    quadros = await turno(chat, api, "quanto gastamos de diesel?")
    assert api.posts == [] and nomes(quadros).count("start") == 1
    textos = [d[0]["content"] for d in dados(quadros, "messages")]
    assert textos == [RESPOSTA]
    snap = await chat.grafo.aget_state(chat.config("u-ana", "c1"))
    assert any(x.content == NAO_GRAVEI for x in snap.values["messages"])
    assert dados(quadros, "done")[0]["status"] == "completed"


async def test_sim_por_texto_tambem_confirma():
    m = modelo(chamar("aprovar_checklists", {"placas": ["RQX1A23"]}), "Aprovado: RQX1A23.")
    api = ApiFalsa(semana=SEMANA)
    chat = chat_web(m)
    await turno(chat, api, "aprova a RQX1A23")
    await turno(chat, api, "sim")
    assert [p for p, _ in api.posts] == ["/checklists/ck-1/aprovar"]


# --- erros viram evento -----------------------------------------------------------------


async def test_erro_do_modelo_vira_evento_error_e_done():
    class Falha(Exception):
        pass

    class ModeloQueFalha:
        def bind_tools(self, *_a, **_k):
            return self

        async def ainvoke(self, *_a, **_k):
            raise Falha("provedor fora")

    chat = ChatWeb(construir_grafo(ModeloQueFalha(), MemorySaver()), novo_id=ids_fixos())  # type: ignore[arg-type]
    quadros = await turno(chat, ApiFalsa(), "oi")
    assert nomes(quadros) == ["start", "error", "done"]
    assert dados(quadros, "error")[0]["code"] == "AGENTE_INTERNO"
    assert dados(quadros, "done")[0]["status"] == "error"


async def test_passou_do_limite_de_passos_vira_evento():
    class GrafoSemFim:
        async def aget_state(self, _):
            return type("S", (), {"interrupts": (), "values": {}})()

        async def astream(self, *_a, **_k):
            from langgraph.errors import GraphRecursionError

            raise GraphRecursionError("limite")
            yield  # pragma: no cover

    quadros = await turno(ChatWeb(GrafoSemFim(), novo_id=ids_fixos()), ApiFalsa(), "oi")
    assert dados(quadros, "error")[0]["code"] == "LIMITE_DE_PASSOS"
    assert nomes(quadros)[-1] == "done"


# --- isolamento, conversa fria e token --------------------------------------------------


async def test_conversa_de_outra_pessoa_e_uma_thread_vazia():
    checkpointer = MemorySaver()
    m = modelo(chamar("gastos_por_periodo"), RESPOSTA, "Ainda não temos conversa.")
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    chat = chat_web(m, checkpointer)
    await turno(chat, api, "quanto de diesel?", conversa="c-ana")

    # a diretoria manda o id da conversa da Ana: não vê nada dela
    assert (await chat.historico(DIRETORIA.id, "c-ana"))["mensagens"] == []
    await turno(chat, ApiFalsa(me=sessao(DIRETORIA)), "e aí?", conversa="c-ana", perfil=DIRETORIA)
    do_outro = m.recebidas[-1]
    assert all("quanto de diesel" not in str(x.content) for x in do_outro)
    # e a da Ana segue intacta, com o artefato pendurado na resposta
    ana = await chat.historico(GESTORA.id, "c-ana")
    assert [x["papel"] for x in ana["mensagens"]] == ["usuario", "assistente"]
    assert ana["mensagens"][1]["artefatos"] == [{"toolCallId": "call-1", **GASTOS}]


async def _conversa_fria(checkpointer_1, checkpointer_2, conversa: str = "c1"):
    primeiro = chat_web(modelo(chamar("gastos_por_periodo"), RESPOSTA), checkpointer_1)
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    await turno(primeiro, api, "quanto de diesel em outubro?", conversa=conversa)

    # outro processo (grafo novo, mesmo Postgres): hidrata com o histórico
    m = modelo("Em setembro foi menos.")
    depois = ChatWeb(construir_grafo(m, checkpointer_2), hoje=lambda: HOJE, novo_id=ids_fixos("p2"))
    quadros = await turno(depois, api, "e em setembro?", conversa=conversa)
    vistas = [str(x.content) for x in m.recebidas[0]]
    assert "quanto de diesel em outubro?" in vistas and RESPOSTA in vistas
    assert dados(quadros, "messages/complete")[0][0]["content"] == "Em setembro foi menos."
    historico = await depois.historico("u-ana", conversa)
    assert [x["texto"] for x in historico["mensagens"]] == [
        "quanto de diesel em outubro?",
        RESPOSTA,
        "e em setembro?",
        "Em setembro foi menos.",
    ]
    assert historico["mensagens"][1]["artefatos"] == [{"toolCallId": "call-1", **GASTOS}]


async def test_conversa_fria_continua_do_checkpoint_em_outro_processo():
    checkpointer = MemorySaver()
    await _conversa_fria(checkpointer, checkpointer)


@pytest.mark.skipif(not URL_TESTE, reason="defina CHECKPOINT_DB_URL_TESTE (Postgres)")
async def test_conversa_fria_no_postgres():
    settings = Settings(_env_file=None, checkpoint_db_url=URL_TESTE)
    cp1, fechar1 = await criar_checkpointer(settings)
    cp2, fechar2 = await criar_checkpointer(settings)  # outro pool = outro processo
    try:
        await _conversa_fria(cp1, cp2, conversa=str(uuid.uuid4()))
    finally:
        await fechar1()
        await fechar2()


async def test_token_delegado_nao_vai_para_o_checkpoint_nem_para_o_fio():
    checkpointer = MemorySaver()

    class ApiComToken(ApiFalsa):
        token = TOKEN  # a ApiDelegadaHttp guarda o token assim, dentro dela

    m = modelo(chamar("aprovar_checklists"), "Aprovados.")
    chat = chat_web(m, checkpointer)
    api = ApiComToken(semana=SEMANA)
    quadros = await turno(chat, api, "aprova tudo")
    quadros += await turno(chat, api, aprovado=True)
    gravado = repr(checkpointer.storage) + repr(checkpointer.writes) + repr(checkpointer.blobs)
    assert "aprovar_checklists" in gravado
    assert TOKEN not in gravado and TOKEN not in str(quadros)


# --- cancelamento -----------------------------------------------------------------------


async def test_fechar_o_stream_para_o_run():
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
    chat = chat_web(m)
    api = ApiLenta()
    entradas = await chat.entradas("u-ana", "c1", "quanto de diesel?", None)
    fluxo = chat.stream(api=api, perfil=GESTORA, conversa_id="c1", entradas=entradas)
    recebidos: list[str] = []

    async def consumir():
        async for q in fluxo:
            recebidos.append(q)

    tarefa = asyncio.create_task(consumir())
    await asyncio.wait_for(comecou.wait(), 5)
    tarefa.cancel()  # o Starlette cancela assim quando o cliente fecha o stream
    with pytest.raises(asyncio.CancelledError):
        await tarefa
    await asyncio.wait_for(cancelada.wait(), 5)
    assert len(m.recebidas) == 1  # o modelo não foi chamado de novo
    assert not any(q.startswith("event: done") for q in recebidos)


# --- o mesmo grafo nos dois canais ------------------------------------------------------


class CanalFalso:
    """Canal mínimo: só registra o que o grafo entregou para desenhar."""

    def __init__(self, nome: str) -> None:
        self.nome = nome
        self.limite = 900
        self.desenhos: list[tuple[str, list[dict[str, Any]]]] = []

    def renderizar_resposta(self, texto, artefatos, *, parcial=False):
        self.desenhos.append((texto, artefatos))
        return f"[{self.nome}] {texto}"

    def pedir_confirmacao(self, acoes):
        return f"[{self.nome}] confirma {len(acoes)}?"

    async def enviar_arquivo(self, destino, arquivo):
        return False


async def test_o_mesmo_grafo_serve_whatsapp_e_web():
    checkpointer = MemorySaver()
    m = modelo(chamar("gastos_por_periodo"), RESPOSTA, chamar("gastos_por_periodo"), RESPOSTA)
    grafo = construir_grafo(m, checkpointer)
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS, OK_GASTOS]})

    falso_zap = CanalFalso("whatsapp")
    zap = ResponderAnalitico(grafo, DelegadorFalso(), lambda _t: api, falso_zap, hoje=lambda: HOJE)
    ana = IdentidadeAgente(tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"])
    resposta = await zap(ana, mensagem("5566", "quanto de diesel?", "q1"))
    assert resposta.texto == f"[whatsapp] {RESPOSTA}"
    assert falso_zap.desenhos == [(RESPOSTA, [GASTOS])]

    web = ChatWeb(grafo, hoje=lambda: HOJE, novo_id=ids_fixos())
    quadros = await turno(web, api, "quanto de diesel?")
    assert web.grafo is zap.grafo
    assert dados(quadros, "artifact") == [{"toolCallId": "call-1", **GASTOS}]
    # threads diferentes no mesmo checkpointer
    assert zap.config("u-ana")["configurable"]["thread_id"] == "analitico:whatsapp:u-ana"
    assert web.config("u-ana", "c1")["configurable"]["thread_id"] == "analitico:web:u-ana:c1"
    # e o canal WhatsApp de verdade continua formatando do jeito dele
    assert "*Gasto com diesel*" in CanalWhatsApp().renderizar_resposta(RESPOSTA, [GASTOS])


async def test_perfil_do_token_vai_ao_prompt():
    m = modelo("Oi, Helena.")
    perfil = PerfilDelegado(id="u-diretoria", nome="Helena", papel="diretoria")
    await turno(chat_web(m), ApiFalsa(me=sessao(perfil)), "oi", perfil=perfil)
    assert "Helena (diretoria)" in m.recebidas[0][0].content
