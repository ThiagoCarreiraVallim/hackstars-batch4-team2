"""Regras sem modelo do grafo analítico: quantias, validação, artefatos, plano e confirmação."""

import pytest

from agent.analitico.artefatos import normalizar, quantias_do_artefato
from agent.analitico.planejador import ler_plano
from agent.analitico.prompt import prompt_sistema
from agent.analitico.qualidade import (
    afirmativo,
    nao_conferem,
    problemas_de_forma,
    quantias,
    reflexao_da_validacao,
    resposta_confirmacao,
)
from tests.apoio_analitico import HOJE


def test_quantias_le_moeda_percentual_e_escala():
    achadas = {
        (q.tipo, round(q.valor, 2), q.texto)
        for q in quantias(
            "Gastamos R$ 1.234,56, R$ 12,3 mil e R$ 2 milhões; alta de 12,5% e 3 por cento."
        )
    }
    assert ("moeda", 1234.56, "R$ 1.234,56") in achadas
    assert ("moeda", 12300.0, "R$ 12,3 mil") in achadas
    assert ("moeda", 2_000_000.0, "R$ 2 milhões") in achadas
    assert ("percentual", 12.5, "12,5%") in achadas
    assert ("percentual", 3.0, "3 por cento") in achadas


@pytest.mark.parametrize(
    ("texto", "bate"),
    [
        ("R$ 12.345,67", True),
        ("R$ 12.346", True),  # arredondado para o inteiro
        ("R$ 12,3 mil", True),
        ("R$ 12.350", False),
        ("R$ 12.345,00", False),
        ("queda de 12,5%", True),
        ("queda de 13%", True),
        ("queda de 14%", False),
    ],
)
def test_nao_conferem_respeita_a_precisao_escrita(texto, bate):
    fontes = [("moeda", 12345.67), ("percentual", -12.5)]
    assert (nao_conferem(texto, fontes) == []) is bate


def test_nao_conferem_aceita_texto_da_ferramenta_e_lista_unica():
    assert nao_conferem("R$ 10,00", [], ["Total: R$ 10,00"]) == []
    assert nao_conferem("R$ 5,00 e R$ 5,00 e 3%", []) == ["R$ 5,00", "3%"]


def test_problemas_de_forma_e_reflexao():
    texto = "Usei gastos_por_periodo da API: 0b8f1f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b " + "x" * 900
    problemas = problemas_de_forma(texto, ["gastos_por_periodo"], 900)
    assert len(problemas) == 4
    assert problemas_de_forma("Tudo certo.", ["gastos_por_periodo"], 900) == []
    reflexao = reflexao_da_validacao(["R$ 1,00"], ["curta demais"])
    assert "R$ 1,00" in reflexao and "curta demais" in reflexao


def test_resposta_confirmacao_e_afirmativo():
    assert resposta_confirmacao("Sim!") is True and resposta_confirmacao("pode") is True
    assert resposta_confirmacao("Não.") is False and resposta_confirmacao("cancela") is False
    assert resposta_confirmacao("quanto gastamos?") is None
    assert afirmativo(True) and afirmativo({"aprovado": True}) and afirmativo("ok")
    assert not afirmativo(None) and not afirmativo({"aprovado": "talvez"}) and not afirmativo(1)


def test_normalizar_artefato():
    assert normalizar({"kind": "metric", "value": 0, "unit": "quantidade"}) is not None
    assert normalizar({"kind": "metric"}) is None  # sem o campo obrigatório
    assert normalizar({"kind": "report", "columns": []}) is None  # report exige rows
    assert normalizar({"kind": "grafico", "x": 1}) is None
    assert normalizar(None) is None and normalizar({}) is None and normalizar([1]) is None


def test_quantias_de_cada_artefato():
    def qs(a):
        return sorted(quantias_do_artefato(a))

    metric = {
        "kind": "metric",
        "value": 1000,
        "unit": "centavos",
        "change": {"value": 5, "unit": "percentual"},
        "compare": [{"label": "meta", "value": 2000, "unit": "centavos"}, "x"],
    }
    assert qs(metric) == [("moeda", 10.0), ("moeda", 20.0), ("percentual", 5.0)]
    bars = {"kind": "bars", "unit": "centavos", "bars": [{"value": 100}, {"value": 300}, "x"]}
    assert qs(bars) == [("moeda", 1.0), ("moeda", 3.0), ("moeda", 4.0)]
    series = {"kind": "series", "unit": "percentual", "points": [{"value": 1.5}, {"value": None}]}
    assert qs(series) == [("percentual", 1.5)]
    report = {
        "kind": "report",
        "columns": [{"key": "a"}, {"key": "v", "unit": "centavos"}],
        "rows": [{"a": "x", "v": 50}],
        "totals": {"a": "Total", "v": 50},
    }
    assert qs(report) == [("moeda", 0.5), ("moeda", 0.5)]
    lista = {"kind": "list", "items": [{"fields": [{"value": 12, "unit": "percentual"}, "x"]}, "y"]}
    assert qs(lista) == [("percentual", 12.0)]
    assert qs({"kind": "metric", "value": True, "unit": "centavos"}) == []
    assert qs({"kind": "metric", "value": 3, "unit": "km"}) == []


def test_ler_plano():
    assert ler_plano('ok {"passos": ["A", "B", " ", 3]}') == ["A", "B"]
    assert ler_plano('{"passos": ["só um"]}') == []
    assert ler_plano('{"passos": "A"}') == [] and ler_plano("{quebrado") == []
    assert ler_plano("") == [] and ler_plano("[1]") == []
    assert len(ler_plano('{"passos": ["1","2","3","4","5","6"]}')) == 5


def test_prompt_com_area_plano_e_correcoes():
    gestor = {
        "nome": "Ana",
        "papel": "gestor_filial",
        "filial_id": "f1",
        "departamento_ids": ["d1"],
    }
    texto = prompt_sistema(gestor, HOJE, limite=900, plano=["A"], reflexoes=["B"], encerrar=True)
    assert "28 de novembro de 2026" in texto and "f1" in texto and "setores d1" in texto
    assert "1. A" in texto and "- B" in texto and "Limite de consultas" in texto
    assert "todas as filiais" in prompt_sistema({"papel": "diretoria"}, HOJE, limite=900)
