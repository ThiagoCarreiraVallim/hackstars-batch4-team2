"""Grafo analítico (#101) com modelo e MCP falsos: um cenário por nó."""

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_openai.chat_models.base import _convert_message_to_dict
from langgraph.checkpoint.memory import MemorySaver

from agent.analitico.api import ResultadoMcp
from agent.analitico.atendimento import MSG_INSTAVEL, ResponderAnalitico
from agent.analitico.grafo import (
    LIMITE_DE_PASSOS,
    MAX_VOLTAS,
    NAO_GRAVEI,
    RECUSADA,
    SEM_RESPOSTA,
    construir_grafo,
)
from agent.analitico.whatsapp import CONTINUAR, CanalWhatsApp
from agent.backend.modelos import IdentidadeAgente
from agent.core.gestores import MSG_ATIVADO, AtendimentoGestor
from tests.apoio_agente import backend_mock, chamar, mensagem, modelo
from tests.apoio_analitico import (
    CATALOGO,
    DIRETORIA,
    GASTOS,
    GRAFICO_PNG,
    HOJE,
    RELATORIO_XLSX,
    TOKEN,
    ApiFalsa,
    DelegadorFalso,
    EvolutionFalsa,
    ferramenta,
    responder,
)

ANA = IdentidadeAgente(tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"])
HELENA = IdentidadeAgente(tipo="usuario", usuario_id="u-diretoria", papeis=["diretoria"])
ERRO_FILIAL = ResultadoMcp(
    texto="[INVALID_INPUT] filial_id: id inválido\nCorrija os argumentos indicados.",
    erro=True,
    categoria="INVALID_INPUT",
)
OK_GASTOS = ResultadoMcp(texto="Diesel em outubro: R$ 12.345,67.", artefato=GASTOS)
SEMANA = [
    {
        "veiculo_id": "v1",
        "placa": "RQX1A23",
        "modelo": "Hilux",
        "status": "em_aprovacao",
        "prazo": "2026-11-27T21:00:00Z",
        "checklist_id": "ck-1",
    },
    {
        "veiculo_id": "v2",
        "placa": "SBR2C34",
        "modelo": "Strada",
        "status": "em_aprovacao",
        "prazo": "2026-11-27T21:00:00Z",
        "checklist_id": "ck-2",
    },
]


def sistema(m, chamada: int) -> str:
    primeira = m.recebidas[chamada][0]
    assert isinstance(primeira, SystemMessage)
    return primeira.content


# --- pergunta simples → 1 ferramenta → resposta ------------------------------------------


async def test_pergunta_simples_uma_ferramenta_e_artefato_fora_do_modelo():
    m = modelo(
        chamar("gastos_por_periodo", {"de": "2026-10-01", "ate": "2026-10-31"}),
        "Em outubro de 2026, na sua filial, o diesel custou R$ 12.345,67 "
        "(12,5% acima de setembro).",
    )
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    r, tokens = responder(m, api)
    resposta = await r(ANA, mensagem("5566", "quanto gastamos de diesel em outubro?", "q1"))

    assert api.chamadas == [("gastos_por_periodo", {"de": "2026-10-01", "ate": "2026-10-31"})]
    assert resposta.ferramentas == ["gastos_por_periodo"]
    assert resposta.texto.startswith("Em outubro de 2026")
    # o canal desenha o artefato abaixo do texto do modelo
    assert "*Gasto com diesel* (01/10/2026 a 31/10/2026): *R$ 12.345,67*" in resposta.texto
    # o modelo leu só o texto curto: o número cru do artefato não chegou a ele
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    enviado = [_convert_message_to_dict(x) for x in m.recebidas[1]]  # o que vai ao OpenRouter
    assert tool.content == OK_GASTOS.texto and "1234567" not in str(enviado)
    assert tool.artifact == GASTOS
    # hidratar: perfil, data de Cuiabá e o token só na fábrica da API
    assert "Ana (gestor de departamento)" in sistema(m, 0) and HOJE.isoformat() in sistema(m, 0)
    assert tokens == [TOKEN] and api.fechada == 1


async def test_leituras_independentes_rodam_juntas():
    pedido = AIMessage(
        content="",
        tool_calls=[
            {"name": "gastos_por_periodo", "args": {}, "id": "a"},
            {"name": "checklists_semana", "args": {}, "id": "b"},
        ],
    )
    lista = {"kind": "list", "title": "Checklist semanal", "items": [{"title": "RQX1A23"}]}
    api = ApiFalsa(
        {
            "gastos_por_periodo": [OK_GASTOS],
            "checklists_semana": [ResultadoMcp(texto="1 pendente", artefato=lista)],
        }
    )
    r, _ = responder(modelo(pedido, "Diesel: R$ 12.345,67. Um checklist pendente."), api)
    resposta = await r(ANA, mensagem("5566", "resumo", "q1"))
    assert sorted(n for n, _ in api.chamadas) == ["checklists_semana", "gastos_por_periodo"]
    assert "*Checklist semanal*" in resposta.texto and "R$ 12.345,67*" in resposta.texto


# --- ferramenta falha → refletir → sucesso ------------------------------------------------


async def test_ferramenta_falha_refletir_e_sucesso():
    m = modelo(
        chamar("gastos_por_periodo", {"filial_id": "Sinop"}),
        chamar("opcoes_filtro", id_="call-2"),
        chamar("gastos_por_periodo", {"filial_id": "f-sinop"}, id_="call-3"),
        "Em outubro, em Sinop: R$ 12.345,67.",
    )
    api = ApiFalsa({"gastos_por_periodo": [ERRO_FILIAL, OK_GASTOS]})
    r, _ = responder(m, api)
    resposta = await r(ANA, mensagem("5566", "diesel em Sinop em outubro?", "q1"))
    assert "tentativa 1 de 2" in sistema(m, 1) and "filial_id: id inválido" in sistema(m, 1)
    assert resposta.texto.startswith("Em outubro, em Sinop: R$ 12.345,67.")
    assert [n for n, _ in api.chamadas] == [
        "gastos_por_periodo",
        "opcoes_filtro",
        "gastos_por_periodo",
    ]


async def test_refletir_no_maximo_duas_vezes_e_erro_interno_nao_reflete():
    m = modelo(
        chamar("gastos_por_periodo", id_="c1"),
        chamar("gastos_por_periodo", id_="c2"),
        chamar("gastos_por_periodo", id_="c3"),
        "Não consegui consultar esse filtro.",
    )
    api = ApiFalsa({"gastos_por_periodo": lambda _: ERRO_FILIAL})
    r, _ = responder(m, api)
    await r(ANA, mensagem("5566", "diesel?", "q1"))
    assert "tentativa 2 de 2" in sistema(m, 3) and "tentativa 3" not in sistema(m, 3)

    interno = ResultadoMcp(texto="[INTERNAL] Falha.", erro=True, categoria="INTERNAL")
    m2 = modelo(chamar("gastos_por_periodo"), "O sistema está fora agora.")
    r2, _ = responder(m2, ApiFalsa({"gastos_por_periodo": [interno]}))
    await r2(ANA, mensagem("5566", "diesel?", "q2"))
    assert "Correções" not in sistema(m2, 1)


async def test_excecao_e_ferramenta_inexistente_viram_erro_para_o_modelo():
    def explode(_):
        raise RuntimeError("rede")

    pedido = AIMessage(
        content="",
        tool_calls=[
            {"name": "gastos_por_periodo", "args": {}, "id": "a"},
            {"name": "apagar_tudo", "args": {}, "id": "b"},
        ],
        invalid_tool_calls=[{"name": "opcoes_filtro", "args": "{", "id": "c", "error": "JSON"}],
    )
    m = modelo(pedido, chamar("opcoes_filtro", id_="d"), "Não consegui agora.")
    api = ApiFalsa({"gastos_por_periodo": explode})
    r, _ = responder(m, api)
    resposta = await r(ANA, mensagem("5566", "diesel?", "q1"))
    tools = {t.tool_call_id: t for t in m.recebidas[1] if isinstance(t, ToolMessage)}
    assert tools["a"].content.startswith("[INTERNAL]") and tools["a"].status == "error"
    assert "não existe" in tools["b"].content  # RESTRICTED nunca roda
    assert tools["c"].content == "[INVALID_INPUT] JSON"
    assert resposta.texto == "Não consegui agora."


# --- número inventado → validar → correção ------------------------------------------------


async def test_numero_inventado_validar_e_correcao():
    m = modelo(
        chamar("gastos_por_periodo"),
        "Em outubro o diesel custou R$ 15.000,00, alta de 30%.",
        "Em outubro de 2026, o diesel custou R$ 12.345,67, alta de 12,5%.",
    )
    r, _ = responder(m, ApiFalsa({"gastos_por_periodo": [OK_GASTOS]}))
    resposta = await r(ANA, mensagem("5566", "diesel em outubro?", "q1"))
    assert "R$ 15.000,00; 30%" in sistema(m, 2)
    assert resposta.texto.startswith("Em outubro de 2026, o diesel custou R$ 12.345,67")
    # a resposta reprovada não fica no histórico
    snap = await r.grafo.aget_state(r.config("u-ana"))
    textos = [x.content for x in snap.values["messages"] if isinstance(x, AIMessage)]
    assert not any("15.000" in t for t in textos)


async def test_validar_volta_uma_vez_so_e_aceita_numero_da_pergunta():
    m = modelo(chamar("gastos_por_periodo"), "Foi R$ 99,00.", "Foi R$ 98,00.")
    r, _ = responder(m, ApiFalsa({"gastos_por_periodo": [OK_GASTOS]}))
    assert (await r(ANA, mensagem("5566", "diesel?", "q1"))).texto.startswith("Foi R$ 98,00.")
    assert len(m.recebidas) == 3

    # número dito pela pessoa e resposta sem consulta passam
    m2 = modelo("Sim, passou de R$ 10.000,00: veja no painel. Qual filial?")
    r2, _ = responder(m2, ApiFalsa())
    resposta = await r2(ANA, mensagem("5566", "passou de R$ 10.000,00?", "q2"))
    assert resposta.texto.startswith("Sim, passou de R$ 10.000,00") and len(m2.recebidas) == 1


async def test_validar_pega_jargao_e_resposta_vazia_vira_aviso():
    m = modelo("Chamei gastos_por_periodo na API.", "Não tenho esse dado.")
    r, _ = responder(m, ApiFalsa())
    assert (await r(ANA, mensagem("5566", "oi", "q1"))).texto == "Não tenho esse dado."
    assert "gastos_por_periodo" in sistema(m, 1) and "termo técnico" in sistema(m, 1)

    r2, _ = responder(modelo(""), ApiFalsa())
    assert (await r2(ANA, mensagem("5566", "oi", "q2"))).texto == SEM_RESPOSTA


# --- teto de voltas -------------------------------------------------------------------------


async def test_teto_de_voltas_fecha_com_resumo_parcial():
    voltas = [chamar("opcoes_filtro", id_=f"c{i}") for i in range(MAX_VOLTAS + 1)]
    m = modelo(*voltas, "Até aqui consultei os filtros da frota.")
    api = ApiFalsa()
    r, _ = responder(m, api)
    resposta = await r(ANA, mensagem("5566", "tudo sobre a frota", "q1"))
    assert len(api.chamadas) == MAX_VOLTAS
    assert "Limite de consultas" in sistema(m, MAX_VOLTAS + 1)
    assert resposta.texto == f"Até aqui consultei os filtros da frota.\n\n{CONTINUAR}"
    # a próxima pergunta começa com orçamento novo
    snap = await r.grafo.aget_state(r.config("u-ana"))
    assert snap.values["parcial"] is True


async def test_teto_sem_resumo_parcial_fecha_direto():
    from agent.analitico.estado import ContextoAnalitico

    voltas = [chamar("opcoes_filtro", id_=f"c{i}") for i in range(MAX_VOLTAS + 1)]
    grafo = construir_grafo(modelo(*voltas), MemorySaver())
    api = ApiFalsa()
    ctx = ContextoAnalitico(
        api=api, perfil=DIRETORIA, id_mensagem="m1", hoje=lambda: HOJE, resumo_parcial=False
    )
    final = await grafo.ainvoke(
        {"messages": [HumanMessage("tudo")]},
        {"configurable": {"thread_id": "t"}, "recursion_limit": 80},
        context=ctx,
    )
    assert final["messages"][-1].content == LIMITE_DE_PASSOS


async def test_pede_ferramenta_depois_do_limite_e_fecha():
    voltas = [chamar("opcoes_filtro", id_=f"c{i}") for i in range(MAX_VOLTAS + 2)]
    r, _ = responder(modelo(*voltas), ApiFalsa())
    resposta = await r(ANA, mensagem("5566", "tudo", "q1"))
    assert resposta.texto == f"{LIMITE_DE_PASSOS}\n\n{CONTINUAR}"


# --- portão com sim/não ---------------------------------------------------------------------


async def test_portao_sim_executa_a_chamada_guardada():
    m = modelo(
        chamar("aprovar_checklists", {"placas": ["rqx-1a23"]}),
        "Pronto: o checklist da RQX1A23 foi aprovado.",
    )
    api = ApiFalsa(semana=SEMANA)
    r, _ = responder(m, api)
    pergunta = await r(ANA, mensagem("5566", "aprova a RQX1A23", "q1"))
    assert pergunta.texto == (
        "Aprovar o checklist de RQX1A23 (o veículo é liberado na hora). Confirma?\n\n"
        "Responda *sim* ou *não*."
    )
    assert api.posts == [] and await r.aguardando(ANA)

    feito = await r(ANA, mensagem("5566", "Sim!", "q2"))
    assert api.posts == [
        ("/checklists/ck-1/aprovar", {"origem": "whatsapp", "id_mensagem": "q2:0"})
    ]
    assert feito.texto == "Pronto: o checklist da RQX1A23 foi aprovado."
    assert feito.ferramentas == ["aprovar_checklists"]
    assert not await r.aguardando(ANA)
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert tool.content == "Aprovado: RQX1A23. Liberado na hora."


async def test_portao_nao_recusa_e_nao_grava():
    m = modelo(chamar("aprovar_checklists"), "Tudo bem, nada foi aprovado.")
    api = ApiFalsa(semana=SEMANA)
    r, _ = responder(m, api)
    pergunta = await r(ANA, mensagem("5566", "aprova tudo", "q1"))
    assert pergunta.texto.startswith("Aprovar todos os checklists em aprovação da sua área")
    resposta = await r(ANA, mensagem("5566", "não", "q2"))
    assert api.posts == [] and resposta.texto == "Tudo bem, nada foi aprovado."
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert tool.content == RECUSADA


async def test_portao_mudou_de_assunto_recusa_e_segue_a_pergunta_nova():
    m = modelo(chamar("aprovar_checklists"), chamar("gastos_por_periodo", id_="g"), "R$ 12.345,67.")
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]}, semana=SEMANA)
    r, _ = responder(m, api)
    await r(ANA, mensagem("5566", "aprova tudo", "q1"))
    resposta = await r(ANA, mensagem("5566", "quanto gastamos de diesel?", "q2"))
    assert api.posts == [] and resposta.texto.startswith("R$ 12.345,67.")
    snap = await r.grafo.aget_state(r.config("u-ana"))
    assert any(x.content == NAO_GRAVEI for x in snap.values["messages"])
    assert len(m.recebidas) == 3  # a recusa não gastou uma volta do modelo


async def test_aprovar_nao_aparece_para_a_diretoria():
    m = modelo(chamar("aprovar_checklists"), "A aprovação é com o gestor da filial.")
    api = ApiFalsa(semana=SEMANA)
    r, _ = responder(m, api, perfil=DIRETORIA)
    resposta = await r(HELENA, mensagem("5566", "aprova tudo", "q1"))
    assert api.posts == [] and resposta.texto == "A aprovação é com o gestor da filial."
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert "não existe" in tool.content


async def test_sim_com_portao_aberto_vai_ao_grafo_e_nao_ao_consentimento():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True
    m = modelo(chamar("aprovar_checklists"), "Aprovados.")
    api = ApiFalsa(semana=SEMANA)
    r, _ = responder(m, api)
    gestores = AtendimentoGestor(backend, responder=r)
    helena = "5566999990090"
    assert "Confirma?" in (await gestores.responder(mensagem(helena, "aprova tudo", "s1")) or "")
    assert await gestores.responder(mensagem(helena, "SIM", "s2")) == "Aprovados."
    assert [p for p, _ in api.posts] == ["/checklists/ck-1/aprovar", "/checklists/ck-2/aprovar"]
    # sem nada pendente, SIM volta a ser só o consentimento
    assert await gestores.responder(mensagem(helena, "sim", "s3")) == MSG_ATIVADO
    assert backend.perguntas[0].ferramentas == []
    assert backend.perguntas[1].ferramentas == ["aprovar_checklists"]


async def test_sim_com_checkpoint_ilegivel_vale_como_consentimento():
    backend = backend_mock()
    backend.consentimentos["u-diretoria"] = True

    class Quebrado:
        async def aguardando(self, _):
            raise RuntimeError("banco fora")

        async def __call__(self, ident, msg):  # pragma: no cover - não deve ser chamado
            raise AssertionError

    gestores = AtendimentoGestor(backend, responder=Quebrado())
    assert await gestores.responder(mensagem("5566999990090", "sim", "s1")) == MSG_ATIVADO


# --- planejador, falhas de infra e segredo --------------------------------------------------


async def test_planejador_ligado_poe_o_plano_no_prompt():
    m = modelo('{"passos": ["Ver gastos de Sinop", "Ver gastos de Sorriso"]}', "Qual período?")
    r, _ = responder(m, ApiFalsa(), planejar=True)
    assert (
        await r(ANA, mensagem("5566", "compare Sinop e Sorriso", "q1"))
    ).texto == "Qual período?"
    assert "1. Ver gastos de Sinop" in sistema(m, 1)

    m2 = modelo("não sei planejar", "Qual período?")
    r2, _ = responder(m2, ApiFalsa(), planejar=True)
    await r2(ANA, mensagem("5566", "compare", "q2"))
    assert "Plano deste pedido" not in sistema(m2, 1)


async def test_delegador_ou_mcp_fora_devolvem_aviso():
    m = modelo("não devia")
    r = ResponderAnalitico(
        construir_grafo(m, MemorySaver()),
        DelegadorFalso(falhar=True),
        lambda _: ApiFalsa(),
        CanalWhatsApp(),
    )
    assert (await r(ANA, mensagem("5566", "oi", "q1"))).texto == MSG_INSTAVEL

    class ApiFora(ApiFalsa):
        async def listar_ferramentas(self):
            raise RuntimeError("fora")

    api = ApiFora()
    r2, _ = responder(m, api)
    assert (await r2(ANA, mensagem("5566", "oi", "q2"))).texto == MSG_INSTAVEL
    assert api.fechada == 1 and m.recebidas == []


async def test_token_nao_vai_para_o_checkpoint():
    checkpointer = MemorySaver()
    m = modelo(chamar("aprovar_checklists"), "Aprovados.")
    r, _ = responder(m, ApiFalsa(semana=SEMANA), checkpointer=checkpointer)
    await r(ANA, mensagem("5566", "aprova tudo", "q1"))
    await r(ANA, mensagem("5566", "sim", "q2"))
    gravado = repr(checkpointer.storage) + repr(checkpointer.writes) + repr(checkpointer.blobs)
    assert "aprovar_checklists" in gravado  # o checkpoint tem a conversa...
    assert TOKEN not in gravado  # ...e não tem o token


# --- relatórios e gráficos pelo WhatsApp (#102) ---------------------------------------------

RESUMO_RELATORIO = (
    "Arquivo relatorio-gastos-2026-10.xlsx pronto (3 linhas, 10/2026, Sua área: AM Sinop); "
    "ele vai junto da sua resposta. Gasto de 10/2026: R$ 12.345,67."
)


async def test_relatorio_vai_como_documento_e_o_texto_fica_so_com_o_resumo():
    m = modelo(
        chamar(
            "gerar_relatorio", {"tipo": "gastos", "formato": "xlsx", "filtros": {"de": "2026-10"}}
        ),
        "Segue a planilha de gastos de outubro de 2026 da sua filial: R$ 12.345,67 no total.",
    )
    api = ApiFalsa(
        {"gerar_relatorio": [ResultadoMcp(texto=RESUMO_RELATORIO, artefato=RELATORIO_XLSX)]},
        catalogo=[*CATALOGO, ferramenta("gerar_relatorio")],
    )
    evo = EvolutionFalsa()
    r, _ = responder(m, api, canal=CanalWhatsApp(enviador=evo))
    resposta = await r(ANA, mensagem("5566999990001", "me manda a planilha de gastos", "q1"))

    assert [x["mediatype"] for x in evo.midias] == ["document"]
    assert evo.midias[0]["numero"] == "5566999990001"
    assert evo.midias[0]["media"] == RELATORIO_XLSX["url"]
    assert resposta.texto == (
        "Segue a planilha de gastos de outubro de 2026 da sua filial: R$ 12.345,67 no total."
    )
    assert "https://" not in resposta.texto
    assert resposta.ferramentas == ["gerar_relatorio"]


async def test_grafico_vai_como_imagem_e_sem_evolution_o_link_vai_no_texto():
    def roteiro():
        return modelo(
            chamar("gerar_grafico", {"ferramenta": "bloqueios_por_periodo"}),
            "Aqui está o gráfico dos bloqueios de outubro.",
        )

    def api():
        return ApiFalsa(
            {"gerar_grafico": [ResultadoMcp(texto="Imagem pronta.", artefato=GRAFICO_PNG)]},
            catalogo=[*CATALOGO, ferramenta("gerar_grafico")],
        )

    evo = EvolutionFalsa()
    r, _ = responder(roteiro(), api(), canal=CanalWhatsApp(enviador=evo))
    ok = await r(ANA, mensagem("5566", "manda um gráfico dos bloqueios", "q1"))
    assert evo.midias[0]["mediatype"] == "image" and evo.midias[0]["mimetype"] == "image/png"
    assert ok.texto == "Aqui está o gráfico dos bloqueios de outubro."

    fora = EvolutionFalsa(falhar=True)
    r2, _ = responder(roteiro(), api(), canal=CanalWhatsApp(enviador=fora))
    sem_anexo = await r2(ANA, mensagem("5566", "manda um gráfico dos bloqueios", "q2"))
    assert sem_anexo.texto.endswith(f"📎 *grafico-bloqueios-2026-10.png*: {GRAFICO_PNG['url']}")


def test_prompt_manda_usar_as_ferramentas_de_arquivo():
    from agent.analitico.prompt import prompt_sistema

    texto = prompt_sistema({"nome": "Ana", "papel": "gestor_filial"}, HOJE, limite=900)
    assert "gerar_relatorio" in texto and "gerar_grafico" in texto
    assert "2 linhas" in texto
