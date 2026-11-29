"""Canal WhatsApp do grafo analítico: cada `kind` de artefato vira texto com *negrito*."""

import pytest

from agent.analitico.whatsapp import (
    CONTINUAR,
    VER_MAIS,
    CanalWhatsApp,
    data_br,
    legenda_arquivo,
    numero_br,
    valor_br,
)
from tests.apoio_analitico import GRAFICO_PNG, RELATORIO_XLSX, EvolutionFalsa

canal = CanalWhatsApp()


def bloco(a: dict) -> str:
    texto = canal.bloco(a)
    assert texto is not None
    return texto


@pytest.mark.parametrize(
    ("valor", "unidade", "esperado"),
    [
        (123456, "centavos", "R$ 1.234,56"),
        (619, "centavos_por_litro", "R$ 6,19/L"),
        (1234.5, "litros", "1.234,5 L"),
        (48300.4, "km", "48.300 km"),
        (9.83, "km_por_litro", "9,83 km/L"),
        (12.5, "percentual", "12,5%"),
        (87, "pontos", "87 pontos"),
        (1500, "quantidade", "1.500"),
        (1, "dias", "1 dia"),
        (3, "dias", "3 dias"),
        (None, "centavos", "—"),
        ("Sinop", None, "Sinop"),
    ],
)
def test_valor_br(valor, unidade, esperado):
    assert valor_br(valor, unidade) == esperado


def test_numero_e_data_br():
    assert numero_br(12.0) == "12" and numero_br(-0.5) == "-0,5"
    assert data_br("2026-10") == "out/2026"
    assert data_br("2026-10-05") == "05/10/2026"
    assert data_br("2026-10-05T14:30:00Z") == "05/10 14:30"
    assert data_br("ontem") == "ontem"


def test_metric_uma_linha():
    a = {
        "kind": "metric",
        "title": "Gasto com diesel",
        "period": {"from": "2026-10", "to": "2026-10"},
        "value": 1234567,
        "unit": "centavos",
        "change": {"value": -4.2, "unit": "percentual", "label": "vs setembro"},
    }
    assert bloco(a) == "*Gasto com diesel* (out/2026): *R$ 12.345,67* (-4,2% vs setembro)"
    sem = {"kind": "metric", "title": "Bloqueados", "value": 3, "unit": "quantidade"}
    assert bloco(sem) == "*Bloqueados*: *3*"


def test_bars_top_5_com_ver_mais():
    barras = [{"label": f"Filial {i}", "value": i * 1000} for i in range(1, 8)]
    texto = bloco({"kind": "bars", "title": "Gasto por filial", "unit": "centavos", "bars": barras})
    linhas = texto.split("\n")
    assert linhas[0] == "*Gasto por filial*"
    assert linhas[1] == "1. Filial 7: R$ 70,00" and linhas[5] == "5. Filial 3: R$ 30,00"
    assert linhas[-1] == VER_MAIS and len(linhas) == 7
    curta = {
        "kind": "bars",
        "title": "X",
        "unit": "litros",
        "bars": [{"label": "A", "value": 2, "series": "2026"}],
    }
    assert bloco(curta) == "*X*\n1. A (2026): 2 L"


def test_series_ultimos_5_pontos():
    pontos = [{"x": f"2026-{m:02d}", "value": m * 100} for m in range(1, 8)]
    texto = bloco(
        {"kind": "series", "title": "Diesel mês a mês", "unit": "centavos", "points": pontos}
    )
    linhas = texto.split("\n")
    assert linhas[1] == "• mar/2026: R$ 3,00" and linhas[5] == "• jul/2026: R$ 7,00"
    assert linhas[-1] == VER_MAIS


def test_report_ate_10_linhas_e_totais():
    a = {
        "kind": "report",
        "title": "Chamados abertos",
        "columns": [
            {"key": "categoria", "label": "Categoria"},
            {"key": "total", "label": "Total", "unit": "quantidade"},
            {"key": "urgente", "label": "Urgente"},
        ],
        "rows": [{"categoria": f"C{i}", "total": i, "urgente": i % 2 == 0} for i in range(12)],
        "totals": {"categoria": "Total", "total": 66},
    }
    linhas = bloco(a).split("\n")
    assert linhas[1] == "• C0: Total 0 · Urgente sim"
    assert len([x for x in linhas if x.startswith("•")]) == 10
    assert "*Total*: Total 66" in linhas and linhas[-1] == VER_MAIS
    vazio = {"kind": "report", "title": "Nada", "columns": [{"key": "a", "label": "A"}], "rows": []}
    assert bloco(vazio) == "*Nada*\nNenhum registro no período."
    assert (
        bloco({"kind": "report", "title": "Sem colunas", "columns": [], "rows": []})
        == "*Sem colunas*"
    )


def test_list_ate_10_itens_com_total():
    itens = [
        {"title": f"ABC1D{i:02d}", "status": "bloqueado", "subtitle": "Hilux"} for i in range(10)
    ]
    texto = bloco(
        {
            "kind": "list",
            "title": "Bloqueados",
            "subtitle": "12 veículos",
            "items": itens,
            "total": 12,
        }
    )
    linhas = texto.split("\n")
    assert linhas[0] == "*Bloqueados* · 12 veículos"
    assert linhas[1] == "• *ABC1D00* (bloqueado) · Hilux"
    assert linhas[-1] == f"e mais 2. {VER_MAIS}"
    assert bloco({"kind": "list", "title": "Vazio", "items": []}) == "*Vazio*\nNada encontrado."


def test_comparison_timeline_e_file():
    comp = {
        "kind": "comparison",
        "title": "Sinop x Sorriso",
        "unit": "centavos",
        "items": [{"label": "Sinop", "value": 100}, {"label": "Sorriso", "value": None}],
    }
    assert bloco(comp) == "*Sinop x Sorriso*\n• Sinop: R$ 1,00\n• Sorriso: —"
    eventos = [
        {"at": f"2026-11-0{i % 9 + 1}T10:00:00Z", "type": "x", "text": f"e{i}"} for i in range(11)
    ]
    texto = bloco({"kind": "timeline", "title": "Histórico", "events": eventos})
    assert texto.split("\n")[1] == "• 01/11 10:00 · e0" and texto.endswith(VER_MAIS)
    arquivo = {
        "kind": "file",
        "title": "Planilha",
        "url": "https://x.test/a.xlsx",
        "name": "a.xlsx",
    }
    assert bloco(arquivo) == "📎 *a.xlsx*: https://x.test/a.xlsx"
    assert canal.bloco({"kind": "desconhecido"}) is None


def test_renderizar_respeita_900_caracteres():
    barras = {
        "kind": "bars",
        "title": "B",
        "unit": "centavos",
        "bars": [{"label": "x" * 100, "value": 1}] * 5,
    }
    texto = canal.renderizar_resposta("**Resumo** de outubro.", [barras] * 3)
    assert texto.startswith("*Resumo* de outubro.\n\n*B*")
    assert len(texto) <= 900 and texto.endswith(VER_MAIS)
    longo = canal.renderizar_resposta("Frase. " * 200, [], parcial=True)
    assert len(longo) <= 900 and longo.endswith(f"…\n\n{CONTINUAR}")
    # artefato desconhecido some sem quebrar
    assert canal.renderizar_resposta("Oi.", [{"kind": "x"}]) == "Oi."


def test_pedir_confirmacao():
    uma = canal.pedir_confirmacao([{"resumo": "Aprovar o checklist de RQX1A23"}])
    assert uma == "Aprovar o checklist de RQX1A23. Confirma?\n\nResponda *sim* ou *não*."
    duas = canal.pedir_confirmacao([{"resumo": "A"}, {"titulo": "B"}])
    assert duas == "Confirma estas ações?\n• A\n• B\n\nResponda *sim* ou *não*."


# --- arquivos (#102) -----------------------------------------------------------------------


async def test_enviar_arquivo_documento_com_legenda():
    evo = EvolutionFalsa()
    c = CanalWhatsApp(enviador=evo)
    assert await c.enviar_arquivo("5566999990001", RELATORIO_XLSX) is True
    assert evo.midias == [
        {
            "numero": "5566999990001",
            "mediatype": "document",
            "mimetype": RELATORIO_XLSX["mimetype"],
            "media": RELATORIO_XLSX["url"],
            "nome": "relatorio-gastos-2026-10.xlsx",
            "legenda": "*Relatório de gastos (XLSX)* (out/2026)\nSua área: AM Sinop",
        }
    ]


async def test_enviar_arquivo_png_vai_como_imagem():
    evo = EvolutionFalsa()
    assert await CanalWhatsApp(enviador=evo).enviar_arquivo("5566", GRAFICO_PNG) is True
    assert evo.midias[0]["mediatype"] == "image"
    assert evo.midias[0]["legenda"] == "*Bloqueios de outubro*"


async def test_enviar_arquivo_sem_enviador_sem_url_ou_com_falha_devolve_false(caplog):
    assert await CanalWhatsApp().enviar_arquivo("5566", RELATORIO_XLSX) is False
    evo = EvolutionFalsa()
    sem_url = {**RELATORIO_XLSX, "url": ""}
    assert await CanalWhatsApp(enviador=evo).enviar_arquivo("5566", sem_url) is False
    assert evo.midias == []
    fora = CanalWhatsApp(enviador=EvolutionFalsa(falhar=True))
    assert await fora.enviar_arquivo("5566999990001", RELATORIO_XLSX) is False
    # LGPD: o log não leva o número
    assert "5566999990001" not in caplog.text


def test_legenda_longa_cortada():
    longa = {**GRAFICO_PNG, "title": "x" * 300}
    assert len(legenda_arquivo(longa)) <= 200
