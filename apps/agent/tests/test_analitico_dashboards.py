"""Dashboards gerados pelo agente (#107): `fixar_no_painel` e `criar_dashboard` param no
portão, gravam só depois do sim e mandam para a API a consulta (ferramenta + argumentos), nunca
o número."""

from __future__ import annotations

import httpx
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from agent.analitico.api import ResultadoMcp
from agent.analitico.escrita import (
    CRIAR_DASHBOARD,
    FIXAR_NO_PAINEL,
    NaoPreparada,
    cartoes_da_conversa,
    descrever_dashboard,
    descrever_fixacao,
    preparar_dashboard,
    preparar_fixacao,
)
from agent.analitico.grafo import RECUSADA
from agent.analitico.prompt import prompt_sistema
from agent.backend.modelos import IdentidadeAgente
from tests.apoio_agente import chamar, mensagem, modelo
from tests.apoio_analitico import (
    DIRETORIA,
    GASTOS,
    GESTORA,
    HOJE,
    ApiFalsa,
    chat_web,
    responder,
    turno,
)

ANA = IdentidadeAgente(tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"])
ARGS_GASTOS = {"de": "2026-10", "ate": "2026-10", "agrupar": "filial"}
OK_GASTOS = ResultadoMcp(texto="Diesel em outubro: R$ 12.345,67.", artefato=GASTOS)
FIXADO = {
    "dashboard": {"id": "d-1", "nome": "Meu painel", "proprio": True},
    "widget": {"id": "w-1", "ferramenta": "gastos_por_periodo", "kind": "metric"},
}


def erro_http(status: int, corpo: dict) -> httpx.HTTPStatusError:
    req = httpx.Request("POST", "http://api/dashboards")
    return httpx.HTTPStatusError(
        str(status), request=req, response=httpx.Response(status, json=corpo, request=req)
    )


def conversa_com_cartao() -> list:
    return [
        HumanMessage("quanto gastamos de diesel em outubro?"),
        AIMessage(
            content="",
            tool_calls=[{"name": "gastos_por_periodo", "args": ARGS_GASTOS, "id": "g1"}],
        ),
        ToolMessage(content="ok", tool_call_id="g1", name="gastos_por_periodo", artifact=GASTOS),
        AIMessage(content="R$ 12.345,67."),
    ]


# --- peças puras --------------------------------------------------------------------------


def test_cartoes_da_conversa_ignoram_arquivo_e_busca_e_abrem_o_grafico():
    mensagens = [
        *conversa_com_cartao(),
        AIMessage(
            content="",
            tool_calls=[
                {"name": "opcoes_filtro", "args": {"busca": "Sinop"}, "id": "o1"},
                {"name": "gerar_relatorio", "args": {"tipo": "gastos"}, "id": "r1"},
                {
                    "name": "gerar_grafico",
                    "args": {
                        "ferramenta": "bloqueios_por_periodo",
                        "argumentos": {"agrupar": "mes"},
                        "titulo": "Bloqueios mês a mês",
                    },
                    "id": "p1",
                },
            ],
        ),
        ToolMessage(
            content="x",
            tool_call_id="o1",
            name="opcoes_filtro",
            artifact={"kind": "list", "title": "Opções", "items": []},
        ),
        ToolMessage(
            content="x",
            tool_call_id="r1",
            name="gerar_relatorio",
            artifact={"kind": "file", "title": "Relatório", "url": "https://x"},
        ),
        ToolMessage(
            content="x",
            tool_call_id="p1",
            name="gerar_grafico",
            artifact={"kind": "file", "title": "Gráfico", "url": "https://x"},
        ),
        ToolMessage(content="sem artefato", tool_call_id="perdida", name="x"),
    ]
    assert cartoes_da_conversa(mensagens) == [
        {
            "tool_call_id": "g1",
            "ferramenta": "gastos_por_periodo",
            "argumentos": ARGS_GASTOS,
            "titulo": "Gasto com diesel",
        },
        {
            "tool_call_id": "p1",
            "ferramenta": "bloqueios_por_periodo",
            "argumentos": {"agrupar": "mes"},
            "titulo": "Bloqueios mês a mês",
        },
    ]


def test_preparar_fixacao_acha_o_cartao_pelo_id_ou_o_ultimo():
    mensagens = conversa_com_cartao()
    pronto = preparar_fixacao({"titulo": "  Diesel  ", "dashboard_id": " d-9 "}, mensagens)
    assert pronto == {
        "tool_call_id": "g1",
        "ferramenta": "gastos_por_periodo",
        "argumentos": ARGS_GASTOS,
        "titulo": "Diesel",
        "dashboard_id": "d-9",
    }
    assert preparar_fixacao({"tool_call_id": "g1"}, mensagens)["titulo"] == "Gasto com diesel"
    for args, conversa in (({"tool_call_id": "inventado"}, mensagens), ({}, [])):
        try:
            preparar_fixacao(args, conversa)
        except NaoPreparada as exc:
            assert exc.categoria == "NOT_FOUND" and "Nada foi gravado" in str(exc)
        else:
            raise AssertionError("devia recusar")


def test_descricoes_e_preparo_do_dashboard():
    assert descrever_fixacao({"titulo": "Diesel"}) == (
        "Fixar “Diesel” no seu painel (ele se atualiza sozinho com os dados de cada dia)"
    )
    assert descrever_fixacao({"dashboard_id": "d"}).startswith(
        "Fixar o último cartão no dashboard escolhido"
    )
    pronto = preparar_dashboard(
        {
            "nome": " Semana ",
            "widgets": [
                {
                    "ferramenta": "gastos_por_periodo",
                    "argumentos": {"agrupar": "filial"},
                    "titulo": "Gasto",
                },
                {"ferramenta": "bloqueios_por_periodo", "titulo": "x" * 100},
                {"titulo": "sem ferramenta"},
                "lixo",
            ],
        },
        [],
    )
    assert pronto["nome"] == "Semana"
    assert [w["ferramenta"] for w in pronto["widgets"]] == [
        "gastos_por_periodo",
        "bloqueios_por_periodo",
    ]
    assert pronto["widgets"][1]["argumentos"] == {}
    assert len(pronto["widgets"][1]["titulo"]) == 80
    assert descrever_dashboard(pronto).startswith(
        "Criar o dashboard “Semana” com 2 widgets: Gasto e"
    )
    assert descrever_dashboard({"nome": "A", "widgets": [{"ferramenta": "f"}]}) == (
        "Criar o dashboard “A” com 1 widget: f"
    )
    muitos = {"nome": "N", "widgets": [{"ferramenta": "f", "titulo": "t"}] * 13}
    for ruim in ({"widgets": [{"ferramenta": "f"}]}, {"nome": "N", "widgets": []}, muitos):
        try:
            preparar_dashboard(ruim, [])
        except NaoPreparada as exc:
            assert exc.categoria == "INVALID_INPUT"
        else:
            raise AssertionError("devia recusar")


def test_quem_ve_as_ferramentas_de_dashboard():
    assert FIXAR_NO_PAINEL.permitida(GESTORA) and CRIAR_DASHBOARD.permitida(DIRETORIA)
    assert not FIXAR_NO_PAINEL.permitida(GESTORA.model_copy(update={"papel": "condutor"}))
    texto = prompt_sistema({"papel": "gestor_filial"}, HOJE, limite=900)
    assert "fixar_no_painel" in texto and "criar_dashboard" in texto


# --- pelo grafo, com o portão ---------------------------------------------------------------


async def test_fixar_passa_pelo_portao_e_grava_a_consulta_do_cartao():
    m = modelo(
        chamar("gastos_por_periodo", ARGS_GASTOS, id_="g1"),
        "Em outubro, o diesel custou R$ 12.345,67.",
        chamar("fixar_no_painel", {}, id_="f1"),
        "Pronto, está no seu painel.",
    )
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    api.rotas_post["/dashboards/fixar"] = FIXADO
    r, _ = responder(m, api)
    await r(ANA, mensagem("5566", "quanto gastamos de diesel em outubro?", "q1"))
    pergunta = await r(ANA, mensagem("5566", "fixa esse gráfico no meu painel", "q2"))
    assert pergunta.texto.startswith("Fixar “Gasto com diesel” no seu painel")
    assert api.posts == [] and await r.aguardando(ANA)

    feito = await r(ANA, mensagem("5566", "sim", "q3"))
    assert api.posts == [
        (
            "/dashboards/fixar",
            {
                "ferramenta": "gastos_por_periodo",
                "argumentos": ARGS_GASTOS,
                "titulo": "Gasto com diesel",
            },
        )
    ]
    assert feito.texto == "Pronto, está no seu painel."
    tool = next(
        x for x in m.recebidas[3] if isinstance(x, ToolMessage) and x.name == "fixar_no_painel"
    )
    assert tool.content.startswith("Fixado no dashboard “Meu painel”.")
    # o número não vai para a API: só a consulta
    assert "1234567" not in str(api.posts)


async def test_fixar_sem_cartao_nem_pede_confirmacao():
    m = modelo(chamar("fixar_no_painel", {}), "Ainda não há gráfico para fixar.")
    api = ApiFalsa()
    r, _ = responder(m, api)
    resposta = await r(ANA, mensagem("5566", "fixa no painel", "q1"))
    assert resposta.texto == "Ainda não há gráfico para fixar."
    assert api.posts == [] and not await r.aguardando(ANA)
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert tool.content.startswith("[NOT_FOUND] Ainda não há cartão")


async def test_criar_dashboard_no_chat_web_confirma_pelo_botao():
    widgets = [
        {
            "ferramenta": "gastos_por_periodo",
            "argumentos": {"agrupar": "filial"},
            "titulo": "Gasto",
        },
        {"ferramenta": "bloqueios_por_periodo", "argumentos": {}, "titulo": "Bloqueios"},
        {"ferramenta": "checklists_semana", "argumentos": {}, "titulo": "Checklists"},
    ]
    m = modelo(
        chamar("criar_dashboard", {"nome": "Semana", "widgets": widgets}),
        "Criei o dashboard Semana.",
    )
    api = ApiFalsa()
    api.rotas_post["/dashboards"] = {"id": "d-2", "nome": "Semana", "widgets": widgets}
    chat = chat_web(m)
    quadros = await turno(chat, api, "monta um dashboard com gasto, bloqueios e checklists")
    [pausa] = [d["__interrupt__"] for n, d in quadros if n == "updates" and "__interrupt__" in d]
    acao = pausa[0]["value"]["acoes"][0]
    assert acao["ferramenta"] == "criar_dashboard"
    assert acao["resumo"] == (
        "Criar o dashboard “Semana” com 3 widgets: Gasto, Bloqueios e Checklists"
    )
    assert api.posts == []

    await turno(chat, api, aprovado=True)
    assert api.posts == [("/dashboards", {"nome": "Semana", "widgets": widgets})]
    snap = await chat.grafo.aget_state(chat.config("u-ana", "c1"))
    tool = next(
        x
        for x in snap.values["messages"]
        if isinstance(x, ToolMessage) and x.name == "criar_dashboard"
    )
    assert (
        tool.content
        == "Dashboard “Semana” criado com 3 widgets. Ele fica em Dashboards, no menu Painel."
    )


async def test_criar_dashboard_recusado_ou_negado_pela_api_nao_grava():
    widgets = [{"ferramenta": "ranking_filiais", "argumentos": {}, "titulo": "Ranking"}]
    m = modelo(
        chamar("criar_dashboard", {"nome": "Rede", "widgets": widgets}),
        "Tudo bem.",
        chamar("criar_dashboard", {"nome": "Rede", "widgets": widgets}, id_="call-2"),
        "O ranking não está no seu perfil.",
    )
    api = ApiFalsa()
    api.rotas_post["/dashboards"] = erro_http(
        422, {"statusCode": 422, "message": "A consulta ranking_filiais não existe no seu perfil."}
    )
    r, _ = responder(m, api)
    await r(ANA, mensagem("5566", "monta um painel da rede", "q1"))
    await r(ANA, mensagem("5566", "não", "q2"))
    assert api.posts == []
    recusa = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert recusa.content == RECUSADA

    await r(ANA, mensagem("5566", "monta de novo", "q3"))
    await r(ANA, mensagem("5566", "sim", "q4"))
    assert [p[0] for p in api.posts] == ["/dashboards"]
    negado = [x for x in m.recebidas[3] if isinstance(x, ToolMessage)][-1]
    assert negado.content == (
        "[INVALID_INPUT] A consulta ranking_filiais não existe no seu perfil. Nada foi gravado."
    )


async def test_historico_web_traz_a_chamada_de_cada_artefato():
    m = modelo(chamar("gastos_por_periodo", ARGS_GASTOS, id_="g1"), "R$ 12.345,67.")
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    chat = chat_web(m)
    await turno(chat, api, "diesel em outubro?")
    historico = await chat.historico("u-ana", "c1")
    resposta = historico["mensagens"][1]
    assert resposta["artefatos"][0]["toolCallId"] == "g1"
    assert resposta["chamadas"] == [{"id": "g1", "nome": "gastos_por_periodo", "args": ARGS_GASTOS}]


async def test_erro_da_api_sem_json_vira_texto_com_o_status():
    m = modelo(
        chamar("gastos_por_periodo", ARGS_GASTOS, id_="g1"),
        "ok",
        chamar("fixar_no_painel", {"dashboard_id": "d-x"}, id_="f1"),
        "Não deu.",
    )
    api = ApiFalsa({"gastos_por_periodo": [OK_GASTOS]})
    req = httpx.Request("POST", "http://api/dashboards/fixar")
    api.rotas_post["/dashboards/fixar"] = httpx.HTTPStatusError(
        "403", request=req, response=httpx.Response(403, text="proibido", request=req)
    )
    r, _ = responder(m, api)
    await r(ANA, mensagem("5566", "diesel?", "q1"))
    pergunta = await r(ANA, mensagem("5566", "fixa no dashboard d-x", "q2"))
    assert "no dashboard escolhido" in pergunta.texto
    await r(ANA, mensagem("5566", "sim", "q3"))
    assert api.posts[0][1]["dashboard_id"] == "d-x"
    negado = [x for x in m.recebidas[3] if isinstance(x, ToolMessage)][-1]
    assert negado.content == "[UNAUTHORIZED] A API recusou (403). Nada foi gravado."
