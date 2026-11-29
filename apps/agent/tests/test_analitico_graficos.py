"""Tipo de gráfico (#134): espelho das regras do domain e a ferramenta local `montar_grafico`."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pytest
from langchain_core.messages import AIMessage, ToolMessage
from langgraph.checkpoint.memory import MemorySaver

from agent.analitico import artefatos as art
from agent.analitico import graficos
from agent.analitico.api import ResultadoMcp
from agent.analitico.escrita import cartoes_da_conversa, preparar_fixacao
from agent.analitico.politica import LOCAIS, montar_catalogo, nomes_por_tipo
from agent.analitico.prompt import prompt_sistema
from agent.analitico.whatsapp import CanalWhatsApp
from tests.apoio_agente import chamar, modelo
from tests.apoio_analitico import (
    CATALOGO,
    GESTORA,
    HOJE,
    ApiFalsa,
    chat_web,
    ferramenta,
    turno,
)

RAIZ = Path(__file__).resolve().parents[3]
DOMAIN = RAIZ / "packages" / "domain" / "src"

# dados simulados
POR_FILIAL = {
    "kind": "bars",
    "title": "Gastos da frota",
    "period": {"from": "2026-10", "to": "2026-10"},
    "unit": "centavos",
    "series": ["Combustível", "Manutenção"],
    "simulado": True,
    "bars": [
        {"label": "AM Sinop", "value": 1624727, "series": "Combustível"},
        {"label": "AM Sinop", "value": 612450, "series": "Manutenção"},
        {"label": "AM Sorriso", "value": 980000, "series": "Combustível"},
    ],
}
SERIE = {
    "kind": "series",
    "title": "Consumo",
    "unit": "litros",
    "points": [{"x": "2026-09", "value": 100.5}, {"x": "2026-10", "value": 120}],
}
RANKING = {
    "kind": "report",
    "title": "Ranking das unidades",
    "columns": [
        {"key": "posicao", "label": "Posição", "unit": "quantidade"},
        {"key": "filial", "label": "Unidade"},
        {"key": "nota", "label": "Nota", "unit": "pontos"},
        {"key": "gasto", "label": "Gasto", "unit": "centavos"},
    ],
    "rows": [
        {"posicao": 1, "filial": "AM Sinop", "nota": 80.5, "gasto": 3704177},
        {"posicao": 2, "filial": "AM Sorriso", "nota": 72, "gasto": None},
        {"posicao": 3, "filial": None, "nota": 60, "gasto": 100},
    ],
    "totals": {"gasto": 3704277},
}
COMPARA = {
    "kind": "comparison",
    "title": "Sinop x Sorriso",
    "unit": "centavos",
    "items": [
        {"label": "Sinop", "value": 100000},
        {"label": "Sorriso", "value": 125000},
        {"label": "Lucas", "value": None},
    ],
}
NOTA = {
    "kind": "metric",
    "title": "Nota da Frota",
    "value": 80,
    "unit": "pontos",
    "compare": [
        {"label": "Meta", "value": 85, "unit": "pontos"},
        {"label": "Gasto", "value": 100, "unit": "centavos"},
    ],
}


def barras(rotulos: list[str], unidade: str = "centavos", valor=lambda i: (i + 1) * 100):
    return {
        "kind": "bars",
        "title": "Gasto por unidade",
        "unit": unidade,
        "bars": [{"label": r, "value": valor(i)} for i, r in enumerate(rotulos)],
    }


# --- paridade com o TypeScript ---------------------------------------------------------------


def _lista_ts(texto: str, nome: str) -> list[str]:
    corpo = re.search(rf"export const {nome} = \[(.*?)\]", texto, re.S)
    assert corpo, nome
    return re.findall(r"'([a-z_]+)'", corpo.group(1))


def _numero_ts(texto: str, nome: str) -> int:
    achado = re.search(rf"export const {nome} = (\d+);", texto)
    assert achado, nome
    return int(achado.group(1))


def test_enum_e_limites_iguais_aos_do_domain():
    artefatos_ts = (DOMAIN / "artefatos.ts").read_text(encoding="utf-8")
    regras_ts = (DOMAIN / "regras" / "visual-grafico.ts").read_text(encoding="utf-8")
    assert tuple(_lista_ts(artefatos_ts, "VISUAIS_GRAFICO")) == art.VISUAIS_GRAFICO
    assert tuple(_lista_ts(regras_ts, "VISUAIS_SERIES")) == art.VISUAIS_SERIES
    for nome in ("MAX_FATIAS", "MIN_RADAR", "MAX_RADAR", "MAX_BARRAS_EM_PE", "MAX_ROTULO_EM_PE"):
        assert _numero_ts(regras_ts, nome) == getattr(art, nome), nome
    somaveis = re.search(r"UNIDADES_SOMAVEIS[^=]*= \[(.*?)\]", regras_ts, re.S)
    assert somaveis and set(re.findall(r"'([a-z_]+)'", somaveis.group(1))) == art.UNIDADES_SOMAVEIS
    # CAMPO_OBRIGATORIO também (o comentário do artefatos.py promete)
    campos = dict(re.findall(r"^\s+(\w+): '(\w+)',$", artefatos_ts, re.M))
    assert {k: campos[k] for k in art.CAMPO_OBRIGATORIO} == art.CAMPO_OBRIGATORIO


# --- regras (mesmos casos do visual-grafico.test.ts) -------------------------------------------


def test_visuais_permitidos_como_no_domain():
    tres = barras(["Sinop", "Sorriso", "Lucas"])
    assert art.visuais_permitidos(tres) == [
        "barras",
        "barras_horizontais",
        "linha",
        "area",
        "pizza",
        "donut",
        "radar",
        "radial",
    ]
    assert art.visuais_permitidos(SERIE) == ["barras", "linha", "area"]
    p = art.visuais_permitidos(POR_FILIAL)
    assert "barras_empilhadas" in p and "pizza" not in p and "radial" not in p
    assert "pizza" not in art.visuais_permitidos(barras(["A", "B", "C"], "km_por_litro"))
    assert "radial" in art.visuais_permitidos(barras(["A", "B", "C"], "km_por_litro"))
    assert "pizza" in art.visuais_permitidos(
        barras(["A", "B", "C"], "percentual", lambda i: [50, 30, 20][i])
    )
    assert "radar" not in art.visuais_permitidos(barras(["A", "B"]))
    assert "radial" not in art.visuais_permitidos(barras([f"U{i}" for i in range(9)]))
    assert "radar" not in art.visuais_permitidos(barras([f"U{i}" for i in range(13)]))
    negativo = barras(["A", "B", "C"], valor=lambda i: -5 if i == 0 else 10)
    assert "pizza" not in art.visuais_permitidos(negativo)
    assert art.visuais_permitidos(barras([])) == ["barras"]
    assert art.visuais_permitidos({"kind": "metric"}) == []


def test_visual_padrao_e_efetivo():
    assert art.visual_padrao(SERIE) == "linha"
    assert art.visual_padrao(barras(["Sinop"])) == "barras"
    assert art.visual_padrao(barras(list("ABCDEFG"))) == "barras_horizontais"
    assert art.visual_padrao(barras(["AM Sinop Matriz Norte"])) == "barras_horizontais"
    assert art.visual_efetivo({**barras(["A", "B", "C"]), "visual": "donut"}) == "donut"
    assert art.visual_efetivo({**POR_FILIAL, "visual": "pizza"}) == "barras"
    assert art.visual_efetivo(SERIE, "pizza") == "linha"
    assert art.quantas_series({**POR_FILIAL, "series": None}) == 2


# --- montar ---------------------------------------------------------------------------------


def test_bars_e_series_so_ganham_o_tipo():
    a = graficos.montar(barras(["A", "B", "C"]), "radar")
    assert a == {**barras(["A", "B", "C"]), "visual": "radar"}
    s = graficos.montar(SERIE, "area", titulo="  Consumo   mês a mês ")
    assert s["visual"] == "area" and s["title"] == "Consumo mês a mês"
    assert s["points"] == SERIE["points"]
    # a fonte não muda (cópia)
    assert "visual" not in SERIE


def test_pizza_de_varias_series_soma_por_categoria_ou_fica_com_uma():
    total = graficos.montar(POR_FILIAL, "pizza")
    assert total["bars"] == [
        {"label": "AM Sinop", "value": 1624727 + 612450},
        {"label": "AM Sorriso", "value": 980000},
    ]
    assert "series" not in total and total["visual"] == "pizza"
    assert "soma das séries" in total["note"] and total["simulado"] is True
    so = graficos.montar(POR_FILIAL, "donut", serie="combustivel")
    assert [b["value"] for b in so["bars"]] == [1624727, 980000]
    assert so["subtitle"] == "Combustível" and "series" not in so["bars"][0]
    with pytest.raises(graficos.ErroGrafico, match="Séries: Combustível, Manutenção"):
        graficos.montar(POR_FILIAL, "pizza", serie="Locação")
    # empilhado mantém as séries
    assert graficos.montar(POR_FILIAL, "barras_empilhadas")["bars"] == POR_FILIAL["bars"]


def test_report_vira_barras_pelas_colunas():
    a = graficos.montar(RANKING, "barras_horizontais", categoria="Unidade", valor="gasto")
    assert a["kind"] == "bars" and a["unit"] == "centavos"
    # linha sem rótulo ou sem número fica de fora; a linha de totais não entra
    assert a["bars"] == [{"label": "AM Sinop", "value": 3704177}]
    assert a["title"] == "Ranking das unidades: Gasto"
    nota = graficos.montar(RANKING, "barras", valor="nota")
    assert nota["unit"] == "pontos" and [b["label"] for b in nota["bars"]] == [
        "AM Sinop",
        "AM Sorriso",
    ]
    with pytest.raises(graficos.ErroGrafico, match="Diga em valor qual coluna"):
        graficos.montar(RANKING, "barras")
    with pytest.raises(graficos.ErroGrafico, match="não existe"):
        graficos.montar(RANKING, "barras", categoria="cidade", valor="gasto")
    with pytest.raises(graficos.ErroGrafico, match="não é numérica"):
        graficos.montar(RANKING, "barras", valor="filial")
    sem_texto = {**RANKING, "rows": [{"posicao": 1, "nota": 2}]}
    with pytest.raises(graficos.ErroGrafico, match="coluna de rótulo"):
        graficos.montar(sem_texto, "barras", valor="nota")
    uma = {
        "kind": "report",
        "title": "Chamados",
        "columns": [{"key": "setor", "label": "Setor"}, {"key": "abertos", "label": "Abertos"}],
        "rows": [{"setor": "Serviços", "abertos": 3}, {"setor": "Peças", "abertos": 1}],
    }
    # uma coluna numérica só: não precisa dizer; sem unidade, quantidade
    assert graficos.montar(uma, "donut")["unit"] == "quantidade"


def test_comparison_e_metric_viram_barras():
    c = graficos.montar(COMPARA, "barras")
    assert c["bars"] == [{"label": "Sinop", "value": 100000}, {"label": "Sorriso", "value": 125000}]
    m = graficos.montar(NOTA, "barras")
    # só os números da mesma unidade do principal
    assert m["bars"] == [{"label": "Nota da Frota", "value": 80}, {"label": "Meta", "value": 85}]
    with pytest.raises(graficos.ErroGrafico, match="não tem com o que comparar"):
        graficos.montar({**NOTA, "compare": []}, "barras")


def test_tipo_que_nao_cabe_e_cartao_que_nao_vira_grafico():
    with pytest.raises(graficos.ErroGrafico, match="eixo do tempo"):
        graficos.montar(SERIE, "pizza")
    with pytest.raises(graficos.ErroGrafico, match="Cabem: barras"):
        graficos.montar(barras(["A", "B"]), "radar")
    with pytest.raises(graficos.ErroGrafico, match="duas séries"):
        graficos.montar(barras(["A", "B"]), "area_empilhada")
    with pytest.raises(graficos.ErroGrafico, match="radial precisa"):
        graficos.montar(barras([f"U{i}" for i in range(9)]), "radial")
    with pytest.raises(graficos.ErroGrafico, match="pizza e donut"):
        graficos.montar(barras(["A", "B"], "pontos"), "donut")
    with pytest.raises(graficos.ErroGrafico, match="Tipo desconhecido"):
        graficos.montar(barras(["A"]), "bolha")
    with pytest.raises(graficos.ErroGrafico, match="não vira gráfico"):
        graficos.montar({"kind": "list", "title": "x", "items": []}, "barras")
    with pytest.raises(graficos.ErroGrafico, match="centavos inteiros"):
        graficos.montar(barras(["A"], valor=lambda _: 10.5), "barras")
    with pytest.raises(graficos.ErroGrafico, match="não tem números"):
        graficos.montar(barras([]), "barras")
    with pytest.raises(graficos.ErroGrafico, match="unidade"):
        graficos.montar({**barras(["A"]), "unit": None}, "barras")
    muitas = barras([f"U{i}" for i in range(501)])
    with pytest.raises(graficos.ErroGrafico, match="demais"):
        graficos.montar(muitas, "barras")


# --- executar (a chamada do modelo) ---------------------------------------------------------


def _conversa(*cartoes: tuple[str, str, dict[str, Any]]) -> list:
    msgs: list = []
    for id_, nome, artefato in cartoes:
        msgs.append(AIMessage(content="", tool_calls=[{"name": nome, "args": {}, "id": id_}]))
        msgs.append(ToolMessage(content="ok", tool_call_id=id_, name=nome, artifact=artefato))
    return msgs


def test_executar_copia_da_fonte_e_erro_claro_sem_ela():
    msgs = _conversa(("c1", "gastos_por_periodo", POR_FILIAL), ("c2", "ranking_filiais", RANKING))
    r = graficos.executar({"fonte": "c1", "tipo": "pizza"}, msgs)
    assert not r.erro and r.artefato["visual"] == "pizza"
    assert "R$" not in r.texto and "1624727" not in r.texto
    assert "Gráfico de pizza" in r.texto
    t = graficos.executar(
        {"fonte": "c2", "tipo": "barras", "categoria": "filial", "valor": " gasto "}, msgs
    )
    assert t.artefato["bars"] == [{"label": "AM Sinop", "value": 3704177}]
    sem = graficos.executar({"fonte": "c9", "tipo": "pizza"}, msgs)
    assert sem.erro and sem.categoria == "INVALID_INPUT"
    assert "c1 (Gastos da frota, bars)" in sem.texto and "c2 (Ranking" in sem.texto
    vazio = graficos.executar({"tipo": "pizza"}, [])
    assert "Consulte o dado antes" in vazio.texto
    nao_cabe = graficos.executar({"fonte": "c1", "tipo": "radar"}, msgs)
    assert nao_cabe.erro and "radar precisa" in nao_cabe.texto
    # cartão com erro ou sem artefato não é fonte
    erro = ToolMessage(content="x", tool_call_id="c3", status="error", artifact=POR_FILIAL)
    assert "c3" not in graficos.artefatos_da_conversa([*msgs, erro])


def test_catalogo_local_so_com_leituras_e_quando_o_canal_desenha():
    leituras = [ferramenta("gastos_por_periodo")]
    com = montar_catalogo(leituras, GESTORA, (), LOCAIS)
    assert nomes_por_tipo(com, "local") == {"montar_grafico"}
    assert nomes_por_tipo(montar_catalogo(leituras, GESTORA, ()), "local") == set()
    assert montar_catalogo([], GESTORA, (), LOCAIS) == []
    funcao = next(c for c in com if c["nome"] == "montar_grafico")["funcao"]
    assert funcao["function"]["parameters"]["required"] == ["fonte", "tipo"]
    assert funcao["function"]["parameters"]["properties"]["tipo"]["enum"] == list(
        art.VISUAIS_GRAFICO
    )


def test_prompt_web_ensina_o_tipo_e_o_whatsapp_fica_no_png():
    web = prompt_sistema({"nome": "Ana"}, HOJE, limite=900, origem="web")
    assert "montar_grafico" in web and "donut (até 8 partes)" in web
    assert "nunca invente dado para o gráfico" in web
    assert "progresso de meta = radial" in web
    zap = prompt_sistema({"nome": "Ana"}, HOJE, limite=900)
    assert "montar_grafico" not in zap and "barras ou linha" in zap
    assert "gerar_grafico" in zap


def test_whatsapp_ignora_o_tipo_sem_quebrar():
    canal = CanalWhatsApp()
    com_tipo = canal.bloco({**barras(["A", "B", "C"]), "visual": "pizza"})
    assert com_tipo == canal.bloco(barras(["A", "B", "C"]))


def test_fixar_cartao_do_montar_grafico_leva_a_consulta_da_fonte_e_o_tipo():
    pedido = AIMessage(
        content="",
        tool_calls=[
            {"name": "gastos_por_periodo", "args": {"agrupar": "filial"}, "id": "c1"},
        ],
    )
    montar = AIMessage(
        content="",
        tool_calls=[
            {"name": "montar_grafico", "args": {"fonte": "c1", "tipo": "pizza"}, "id": "c2"}
        ],
    )
    pizza = graficos.montar(POR_FILIAL, "pizza")
    msgs = [
        pedido,
        ToolMessage(
            content="ok", tool_call_id="c1", name="gastos_por_periodo", artifact=POR_FILIAL
        ),
        montar,
        ToolMessage(content="ok", tool_call_id="c2", name="montar_grafico", artifact=pizza),
    ]
    cartoes = cartoes_da_conversa(msgs)
    assert cartoes[-1] == {
        "tool_call_id": "c2",
        "ferramenta": "gastos_por_periodo",
        "argumentos": {"agrupar": "filial"},
        "titulo": "Gastos da frota",
        "visual": "pizza",
    }
    assert preparar_fixacao({}, msgs)["visual"] == "pizza"
    # tabela que virou barras: o formato muda, não vira widget de barras
    tabela = [
        AIMessage(content="", tool_calls=[{"name": "ranking_filiais", "args": {}, "id": "r1"}]),
        ToolMessage(content="ok", tool_call_id="r1", name="ranking_filiais", artifact=RANKING),
        AIMessage(
            content="",
            tool_calls=[
                {"name": "montar_grafico", "args": {"fonte": "r1", "tipo": "barras"}, "id": "r2"}
            ],
        ),
        ToolMessage(
            content="ok",
            tool_call_id="r2",
            name="montar_grafico",
            artifact=graficos.montar(RANKING, "barras", valor="gasto"),
        ),
    ]
    assert [c["tool_call_id"] for c in cartoes_da_conversa(tabela)] == ["r1"]


# --- grafo: chat web ------------------------------------------------------------------------


async def test_chat_web_monta_o_grafico_sem_consultar_de_novo():
    m = modelo(
        chamar("gastos_por_periodo", {"agrupar": "filial"}, "c1"),
        chamar("montar_grafico", {"fonte": "c1", "tipo": "pizza"}, "c2"),
        "Em outubro, a filial AM Sinop gastou mais: R$ 22.371,77.",
    )
    api = ApiFalsa({"gastos_por_periodo": [ResultadoMcp(texto="Gastos.", artefato=POR_FILIAL)]})
    quadros = await turno(chat_web(m), api, "mostra o gasto por filial em pizza")
    artefatos = [d for n, d in quadros if n == "artifact"]
    assert [a["toolCallId"] for a in artefatos] == ["c1", "c2"]
    assert artefatos[1]["visual"] == "pizza" and artefatos[1]["kind"] == "bars"
    # a soma por filial veio do código, e o validar aceita (o número está no artefato)
    assert [d for n, d in quadros if n == "validation"][-1] == {"ok": True, "issues": []}
    # só uma consulta à API: o gráfico saiu do cartão
    assert api.chamadas == [("gastos_por_periodo", {"agrupar": "filial"})]


async def test_rodada_seguinte_usa_o_cartao_do_checkpoint():
    m = modelo(
        chamar("gastos_por_periodo", {}, "c1"),
        "Os gastos estão no cartão.",
        chamar("montar_grafico", {"fonte": "c1", "tipo": "donut"}, "c2"),
        "Pronto, em donut.",
    )
    api = ApiFalsa({"gastos_por_periodo": [ResultadoMcp(texto="Gastos.", artefato=POR_FILIAL)]})
    chat = chat_web(m, MemorySaver())
    await turno(chat, api, "gastos de outubro por filial")
    quadros = await turno(chat, api, "mostra isso em donut")
    [a] = [d for n, d in quadros if n == "artifact"]
    assert a["toolCallId"] == "c2" and a["visual"] == "donut"
    assert len(api.chamadas) == 1


async def test_whatsapp_nao_ve_a_ferramenta_local():
    from tests.apoio_analitico import responder

    m = modelo(chamar("montar_grafico", {"fonte": "c1", "tipo": "pizza"}), "Não tenho o dado.")
    api = ApiFalsa(catalogo=CATALOGO)
    r, _ = responder(m, api)
    from agent.backend.modelos import IdentidadeAgente
    from tests.apoio_agente import mensagem

    ana = IdentidadeAgente(tipo="usuario", usuario_id="u-ana", papeis=["gestor_filial"])
    await r(ana, mensagem("5566", "gasto em pizza", "q1"))
    tool = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert tool.status == "error" and "não existe para esta pessoa" in tool.content
