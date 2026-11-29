"""Cópia em Python da regra do checklist semanal (C2) para o backend mock.

A fonte da verdade é `packages/domain/src/regras/checklist-semanal.ts`: a semana começa na
segunda 00:00, o prazo é sexta 17:00 em Cuiabá (UTC-4 fixo) e a entrega fora do prazo fica
em aprovação por 10 min. Com a API real, o status vem pronto do `GET /checklists/semana`.
"""

from datetime import datetime, timedelta
from typing import Literal

from agent.backend.modelos import ChecklistSemana
from agent.core.contexto import FUSO_MT

StatusSemana = Literal["entregue", "pendente", "vence_24h", "em_aprovacao", "bloqueado"]

PRAZO_DIA_SEMANA = 4  # datetime.weekday(): 4 = sexta
PRAZO_HORA = 17
APROVACAO_AUTOMATICA = timedelta(minutes=10)
DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


def inicio_da_semana(agora: datetime) -> datetime:
    """Segunda 00:00 (Cuiabá) da semana de `agora`."""
    local = agora.astimezone(FUSO_MT)
    meia_noite = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return meia_noite - timedelta(days=local.weekday())


def prazo_da_semana(agora: datetime) -> datetime:
    """Sexta 17:00 (Cuiabá) da semana de `agora`."""
    return inicio_da_semana(agora) + timedelta(days=PRAZO_DIA_SEMANA, hours=PRAZO_HORA)


def ultimo_prazo_vencido(agora: datetime) -> datetime:
    prazo = prazo_da_semana(agora)
    return prazo if agora >= prazo else prazo - timedelta(days=7)


def situacao_semana(
    entregues_em: list[datetime],
    pendente: tuple[datetime, datetime] | None,
    agora: datetime,
) -> tuple[StatusSemana, datetime, datetime | None]:
    """(status, prazo, aprovacao_ate). `pendente` = (enviado_em, aprovacao_ate) do checklist
    em aprovação, se houver. Em `bloqueado`/`em_aprovacao` o prazo é o que venceu."""
    aprovado = pendente is not None and pendente[1] <= agora
    entregas = [*entregues_em, pendente[0]] if pendente and aprovado else list(entregues_em)
    vencido = ultimo_prazo_vencido(agora)
    if pendente and not aprovado:
        return "em_aprovacao", vencido, pendente[1]
    desde = inicio_da_semana(vencido)
    if not any(d >= desde for d in entregas):
        return "bloqueado", vencido, None
    prazo = prazo_da_semana(agora)
    if any(d >= inicio_da_semana(agora) for d in entregas):
        return "entregue", prazo, None
    if timedelta(0) < prazo - agora <= timedelta(days=1):
        return "vence_24h", prazo, None
    return "pendente", prazo, None


def prazo_br(prazo: datetime) -> str:
    """'sexta, 05/12 às 17:00' no relógio de Cuiabá."""
    local = prazo.astimezone(FUSO_MT)
    return f"{DIAS[local.weekday()]}, {local:%d/%m} às {local:%H:%M}"


def hora_mt(dt: datetime) -> str:
    return f"{dt.astimezone(FUSO_MT):%H:%M}"


def texto_situacao(linha: ChecklistSemana) -> str:
    """Status do C2 em texto para a LLM (meu_veiculo, proximos_vencimentos)."""
    prazo = prazo_br(linha.prazo)
    if linha.status == "entregue":
        texto = f"entregue nesta semana (próximo prazo: {prazo_br(linha.prazo + timedelta(7))})"
    elif linha.status == "vence_24h":
        texto = f"vence em menos de 24 h ({prazo})"
    elif linha.status == "em_aprovacao":
        ate = hora_mt(linha.aprovacao_ate) if linha.aprovacao_ate else "em até 10 minutos"
        texto = f"em aprovação, liberação automática às {ate}"
    elif linha.status == "bloqueado":
        texto = f"BLOQUEADO: não entregue até {prazo}. Fazer o checklist libera em até 10 minutos."
    else:
        texto = f"pendente, prazo {prazo}"
    if linha.fotos_refazer:
        texto += f" Foto(s) a refazer: {', '.join(linha.fotos_refazer)}."
    return texto
