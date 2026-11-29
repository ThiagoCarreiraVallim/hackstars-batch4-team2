"""Regra do checklist semanal (C2) em Python: mesmos casos de borda do packages/domain."""

from datetime import UTC, datetime

from agent.backend.modelos import ChecklistSemana
from agent.core.checklist_semanal import (
    inicio_da_semana,
    prazo_br,
    prazo_da_semana,
    situacao_semana,
    texto_situacao,
    ultimo_prazo_vencido,
)
from agent.core.contexto import FUSO_MT


def mt(dia: int, mes: int, h: int, m: int = 0) -> datetime:
    return datetime(2026, mes, dia, h, m, tzinfo=FUSO_MT)


SEGUNDA = mt(30, 11, 0)
PRAZO = mt(4, 12, 17)
PRAZO_ANTERIOR = mt(27, 11, 17)
SEMANA_PASSADA = mt(25, 11, 9)


def situacao(agora, entregues=(SEMANA_PASSADA,), pendente=None):
    return situacao_semana(list(entregues), pendente, agora)


def test_semana_e_prazo_em_cuiaba():
    assert inicio_da_semana(SEGUNDA) == SEGUNDA
    assert inicio_da_semana(mt(6, 12, 23, 59)) == SEGUNDA
    # domingo 23:30 em Cuiabá já é segunda em UTC, mas a semana é a de Cuiabá
    assert inicio_da_semana(datetime(2026, 11, 30, 3, 30, tzinfo=UTC)) == mt(23, 11, 0)
    assert prazo_da_semana(mt(1, 12, 10)) == PRAZO
    assert ultimo_prazo_vencido(mt(4, 12, 16, 59)) == PRAZO_ANTERIOR
    assert ultimo_prazo_vencido(PRAZO) == PRAZO
    assert prazo_br(PRAZO) == "sexta, 04/12 às 17:00"


def test_casos_de_borda():
    # segunda 00:00 depois de semana entregue: pendente
    assert situacao(SEGUNDA) == ("pendente", PRAZO, None)
    assert situacao(mt(3, 12, 16, 59))[0] == "pendente"
    # quinta 17:00 e sexta 16:59: vence_24h
    assert situacao(mt(3, 12, 17))[0] == "vence_24h"
    assert situacao(mt(4, 12, 16, 59)) == ("vence_24h", PRAZO, None)
    # sexta 17:00 sem entrega: bloqueado, com o prazo que venceu
    assert situacao(PRAZO) == ("bloqueado", PRAZO, None)
    assert situacao(mt(2, 12, 10), [mt(18, 11, 9)]) == ("bloqueado", PRAZO_ANTERIOR, None)
    assert situacao(mt(2, 12, 10), [])[0] == "bloqueado"


def test_entrega_no_sabado_fica_em_aprovacao_por_10_min():
    sabado = mt(5, 12, 10)
    pendente = (sabado, mt(5, 12, 10, 10))
    assert situacao(mt(5, 12, 10, 5), pendente=pendente) == ("em_aprovacao", PRAZO, pendente[1])
    # passou o aprovacao_ate: conta como entregue (aprovação automática preguiçosa)
    assert situacao(mt(5, 12, 10, 10), pendente=pendente) == ("entregue", PRAZO, None)
    # segunda seguinte: a entrega de sábado cobre o prazo vencido
    assert situacao(mt(7, 12, 8), [SEMANA_PASSADA, sabado])[:2] == ("pendente", mt(11, 12, 17))


def test_entrega_na_terca_vale_ate_domingo():
    terca = mt(1, 12, 9)
    for agora in (terca, PRAZO, mt(6, 12, 23, 59)):
        assert situacao(agora, [SEMANA_PASSADA, terca])[:2] == ("entregue", PRAZO)


def linha(status, **extra) -> ChecklistSemana:
    return ChecklistSemana(
        veiculo_id="v1", placa="ABC1D23", modelo="Hilux", status=status, prazo=PRAZO, **extra
    )


def test_texto_de_cada_status():
    assert texto_situacao(linha("entregue")) == (
        "entregue nesta semana (próximo prazo: sexta, 11/12 às 17:00)"
    )
    assert texto_situacao(linha("pendente")) == "pendente, prazo sexta, 04/12 às 17:00"
    assert texto_situacao(linha("vence_24h")) == "vence em menos de 24 h (sexta, 04/12 às 17:00)"
    assert texto_situacao(linha("em_aprovacao", aprovacao_ate=mt(5, 12, 10, 10))) == (
        "em aprovação, liberação automática às 10:10"
    )
    assert texto_situacao(linha("bloqueado", fotos_refazer=["traseira", "painel"])) == (
        "BLOQUEADO: não entregue até sexta, 04/12 às 17:00. Fazer o checklist libera em até "
        "10 minutos. Foto(s) a refazer: traseira, painel."
    )
