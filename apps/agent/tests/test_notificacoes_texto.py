"""Textos fixos dos avisos ativos (C1): por tipo, por variante, data em Cuiabá."""

import re
from datetime import UTC, datetime

import pytest

from agent.backend.modelos import Pessoa
from agent.notificacoes_texto import data_aviso, posicao_legivel, texto_aviso

PRAZO = datetime(2025, 12, 5, 21, tzinfo=UTC)  # sexta, 17:00 em Cuiabá
ATE = datetime(2025, 12, 5, 22, 10, tzinfo=UTC)  # 18:10 em Cuiabá
CHK = {"placa": "ABC1D23", "prazo": PRAZO, "aprovacao_ate": None}
EMOJI = re.compile("[\U0001f300-\U0001faff\u2600-\u27bf]")


def pessoa(papel="condutor"):
    return Pessoa(
        id="p-teste",
        nome="Fulana de Teste",
        telefone="5566999990077",
        papel=papel,
        filial_id="f-sinop",
        simulado=True,
    )


CONDUTOR = pessoa()
GESTORA = pessoa("gestor_filial")


def test_data_em_cuiaba():
    assert data_aviso(PRAZO) == "sexta, 05/12 às 17:00"


CASOS = [
    ("checklist_lembrete", CHK, GESTORA, ["ainda não foi entregue", "Prazo: *sexta, 05/12"]),
    ("checklist_bloqueio", CHK, GESTORA, ["Veículo *ABC1D23* bloqueado", "já foram avisados"]),
    (
        "checklist_em_aprovacao",
        {**CHK, "aprovacao_ate": ATE},
        GESTORA,
        ["acontece às *18:10*", 'responda "aprovar"'],
    ),
    ("checklist_em_aprovacao", CHK, GESTORA, ["acontece em até 10 minutos"]),
    ("checklist_liberado", CHK, GESTORA, ["Veículo *ABC1D23* liberado: checklist aprovado."]),
    (
        "chamado_atualizado",
        {"protocolo": "CH-0001", "status": "em_andamento", "responsavel": "Oficina Teste"},
        CONDUTOR,
        ["Seu chamado *CH-0001* está em tratamento, com Oficina Teste."],
    ),
    (
        "chamado_atualizado",
        {"protocolo": "CH-0002", "status": "aguardando_orcamento", "responsavel": None},
        GESTORA,
        ["Seu chamado *CH-0002* está aguardando orcamento."],
    ),
    (
        "emprestimo_atualizado",
        {"codigo": "EMP-1", "situacao": "autorizado", "placa": "XYZ4E56"},
        CONDUTOR,
        ["O empréstimo *EMP-1* do veículo *XYZ4E56* está autorizado."],
    ),
    (
        "checklist_foto_reprovada",
        {"placa": "ABC1D23", "posicoes": ["traseira"], "motivo": "foto escura"},
        CONDUTOR,
        ["A foto da traseira do checklist do veículo *ABC1D23* não pôde ser validada"],
    ),
    (
        "checklist_foto_reprovada",
        {"placa": "ABC1D23", "posicoes": ["traseira", "painel_hodometro", "teto"], "motivo": None},
        CONDUTOR,
        ["As fotos da traseira, do painel e de teto", "não puderam ser validadas. Envie novas"],
    ),
    (
        "checklist_recusado",
        {"placa": "ABC1D23", "checklist_id": "c1", "motivo": "Fotos borradas"},
        CONDUTOR,
        ["Seu checklist do veículo *ABC1D23* foi recusado: Fotos borradas. Faça um novo pelo app."],
    ),
]


@pytest.mark.parametrize(("tipo", "dados", "quem", "trechos"), CASOS)
def test_texto_por_tipo_e_variante(tipo, dados, quem, trechos):
    texto = texto_aviso(tipo, dados, quem)
    for trecho in trechos:
        assert trecho in texto
    assert len(texto.splitlines()) <= 4
    assert not EMOJI.search(texto)
    assert "de Teste" not in texto


RODAPE = "Prazo semanal: todas as sextas-feiras, até as 17:00."
QUINTA_18H = datetime(2025, 12, 4, 22, tzinfo=UTC)  # 23 h antes do prazo
QUARTA_8H = datetime(2025, 12, 3, 12, tzinfo=UTC)  # 2 dias e 9 h antes do prazo

ESTADOS = [
    (
        "checklist_lembrete",
        CHK,
        QUARTA_8H,
        "🕘 *Lembrete amigável* · ABC1D23. Seu checklist semanal está disponível. "
        "Reserve alguns segundos para atualizá-lo.\n" + RODAPE,
    ),
    (
        "checklist_lembrete",
        CHK,
        QUINTA_18H,
        "⚠ *Prazo próximo* · ABC1D23. Atualize seu checklist até *sexta, 05/12 às 17:00* "
        "para evitar interrupções no abastecimento.\n" + RODAPE,
    ),
    (
        "checklist_bloqueio",
        CHK,
        ATE,
        "🔒 *Regularização necessária* · ABC1D23. Abastecimento temporariamente indisponível. "
        "Regularize seu checklist ou solicite suporte ao gestor.\n" + RODAPE,
    ),
    (
        "checklist_em_aprovacao",
        CHK,
        ATE,
        "⏳ *Quase lá* · ABC1D23. Checklist recebido. A liberação acontece em até 10 minutos.\n"
        + RODAPE,
    ),
    (
        "checklist_em_aprovacao",
        {**CHK, "aprovacao_ate": ATE},
        ATE,
        "⏳ *Quase lá* · ABC1D23. Checklist recebido. A liberação acontece até as *18:10*.\n"
        + RODAPE,
    ),
    (
        "checklist_liberado",
        CHK,
        ATE,
        "✅ *Tudo em dia!* · ABC1D23. Parabéns! Seu checklist está atualizado.",
    ),
]


@pytest.mark.parametrize(("tipo", "dados", "agora", "esperado"), ESTADOS)
def test_condutor_nos_5_estados_da_comunicacao_progressiva(tipo, dados, agora, esperado):
    assert texto_aviso(tipo, dados, CONDUTOR, agora) == esperado


def test_lembrete_sem_agora_usa_o_relogio():
    # prazo de 2025 já passou: sem `agora`, o lembrete é o de prazo próximo
    assert texto_aviso("checklist_lembrete", CHK, CONDUTOR).startswith("⚠ *Prazo próximo*")


def test_posicao_e_tipo_desconhecido():
    assert posicao_legivel("lateral_esquerda") == "da lateral esquerda"
    with pytest.raises(ValueError):
        texto_aviso("outro", {}, CONDUTOR)
