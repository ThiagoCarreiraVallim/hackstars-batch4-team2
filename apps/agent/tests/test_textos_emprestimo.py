"""Texto do aviso `emprestimo_atualizado` (F01, #45): todas as situações e a falta dos opcionais."""

import re
from datetime import UTC, datetime

import pytest

from agent.backend.modelos import Pessoa
from agent.notificacoes_texto import texto_aviso
from agent.textos_emprestimo import texto_emprestimo_atualizado

EMOJI = re.compile("[\U0001f300-\U0001faff\u2600-\u27bf]")
BASE = {"codigo": "EMP-0002", "placa": "QRS1A23"}
COMPLETO = {
    **BASE,
    "departamento_origem": "Comercial",
    "departamento_destino": "Serviços",
    "dias": 3,
    "motivo": "Atendimento em campo",
}


def dados(situacao, **extra):
    return {**COMPLETO, "situacao": situacao, **extra}


CASOS = [
    (
        dados("solicitado"),
        "gestao_frota",
        "Pedido de empréstimo *EMP-0002*: *QRS1A23* do Comercial para o Serviços, 3 dias. "
        "Autorize no painel em Empréstimos.",
    ),
    (
        dados("solicitado"),
        "gestor_origem",
        "O Serviços pediu emprestado o *QRS1A23* (empréstimo *EMP-0002*, 3 dias). "
        "O Gestor de Frota autoriza.",
    ),
    (
        dados("recusado", motivo_recusa="Veículo vai para revisão."),
        "solicitante",
        "Empréstimo *EMP-0002* recusado: Veículo vai para revisão.",
    ),
    (
        dados("saida_pendente"),
        "solicitante",
        "Empréstimo *EMP-0002* autorizado. O *QRS1A23* sai depois do checklist de saída, "
        "feito pelo setor que empresta.",
    ),
    (
        dados("saida_pendente"),
        "gestor_origem",
        "Empréstimo *EMP-0002* autorizado. Indique alguém para o checklist de saída do "
        "*QRS1A23* no painel, em Empréstimos.",
    ),
    (
        dados("saida_pendente", etapa="saida"),
        "executor",
        "Você foi indicado para o checklist de saída do *QRS1A23* (empréstimo *EMP-0002*). "
        "Abra o app FrotAI: a tarefa está na tela inicial.",
    ),
    (
        dados("devolucao_pendente"),
        "executor",
        "Você foi indicado para o checklist de devolução do *QRS1A23* (empréstimo *EMP-0002*). "
        "Abra o app FrotAI: a tarefa está na tela inicial.",
    ),
    (
        dados("devolucao_pendente"),
        "solicitante",
        "Devolução do *QRS1A23* (*EMP-0002*): falta o checklist de devolução.",
    ),
    (
        dados("emprestado", devolucao_prevista=datetime(2025, 12, 5, 21, tzinfo=UTC)),
        "condutor",
        "Você está com o *QRS1A23* emprestado (*EMP-0002*). Devolução prevista: 05/12 às 17:00.",
    ),
    (
        dados("emprestado", devolucao_prevista="2025-12-05T21:00:00+00:00"),
        "solicitante",
        "*QRS1A23* emprestado ao Serviços (*EMP-0002*). Devolução prevista: 05/12 às 17:00.",
    ),
    (
        dados("devolvido", km_rodados=1398, problemas_novos=["Pneus em bom estado?"]),
        "gestor_origem",
        "*QRS1A23* devolvido ao Comercial (*EMP-0002*). 1.398 km rodados. "
        "Problema novo: Pneus em bom estado? Responsável: gestor do Serviços.",
    ),
    (
        dados("devolvido", km_rodados=398, problemas_novos=["A", "B"]),
        "gestao_frota",
        "*QRS1A23* devolvido ao Comercial (*EMP-0002*). 398 km rodados. "
        "Problemas novos: A; B. Responsável: gestor do Serviços.",
    ),
    (
        dados("devolvido", km_rodados=10, problemas_novos=[]),
        "solicitante",
        "*QRS1A23* devolvido ao Comercial (*EMP-0002*). 10 km rodados. Sem problema novo.",
    ),
    (dados("cancelado"), None, "Empréstimo *EMP-0002* do *QRS1A23* cancelado."),
]


@pytest.mark.parametrize(("dados_", "papel", "esperado"), CASOS)
def test_texto_por_situacao(dados_, papel, esperado):
    texto = texto_emprestimo_atualizado(dados_, papel)
    assert texto == esperado
    assert len(texto.splitlines()) <= 4
    assert not EMOJI.search(texto)


SEM_OPCIONAIS = [
    ("solicitado", "gestao_frota", "Pedido de empréstimo *EMP-0002*: *QRS1A23*. Autorize"),
    ("solicitado", "gestor_origem", "Pediram emprestado o *QRS1A23* (empréstimo *EMP-0002*)."),
    ("recusado", "solicitante", "Empréstimo *EMP-0002* recusado."),
    ("emprestado", "solicitante", "*QRS1A23* emprestado (*EMP-0002*)."),
    ("emprestado", "condutor", "Você está com o *QRS1A23* emprestado (*EMP-0002*)."),
    ("devolvido", None, "*QRS1A23* devolvido (*EMP-0002*)."),
    ("retirado", None, "O empréstimo *EMP-0002* do veículo *QRS1A23* está retirado."),
    ("solicitado", None, "Pedido de empréstimo *EMP-0002*: *QRS1A23*. Autorize"),
]


@pytest.mark.parametrize(("situacao", "papel", "inicio"), SEM_OPCIONAIS)
def test_sem_opcionais_o_texto_encurta(situacao, papel, inicio):
    texto = texto_emprestimo_atualizado({**BASE, "situacao": situacao}, papel)
    assert texto.startswith(inicio)


def test_opcionais_parciais_e_data_invalida():
    so_origem = {**BASE, "situacao": "solicitado", "departamento_origem": "Comercial", "dias": 1}
    assert "*QRS1A23* do Comercial, 1 dia." in texto_emprestimo_atualizado(so_origem)
    sem_data = {**BASE, "situacao": "emprestado", "devolucao_prevista": "amanhã"}
    assert texto_emprestimo_atualizado(sem_data, "condutor").endswith("(*EMP-0002*).")
    ingenua = {**BASE, "situacao": "emprestado", "devolucao_prevista": datetime(2025, 12, 5, 21)}
    assert "05/12 às 17:00" in texto_emprestimo_atualizado(ingenua, "condutor")
    assert (
        texto_emprestimo_atualizado({**BASE, "situacao": "solicitado", "dias": 0}).count(",") == 0
    )


def test_template_do_c1_usa_o_papel_dos_dados():
    pessoa = Pessoa(
        id="p", nome="Fulana de Teste", telefone="5566999990077", papel="condutor",
        filial_id="f", simulado=True,
    )  # fmt: skip
    texto = texto_aviso(
        "emprestimo_atualizado", dados("saida_pendente", papel_destinatario="executor"), pessoa
    )
    assert texto.startswith("Você foi indicado para o checklist de saída")
    assert "de Teste" not in texto
