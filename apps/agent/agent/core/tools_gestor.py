"""Modo gestor no WhatsApp (#40): resumo da semana, bloqueados, chamados atrasados e
aprovação de checklist, sobre o contrato C2 (checklist semanal) e o C3 (gastos).

O escopo é aplicado aqui, não só no prompt:
- gestor_filial: veículos da própria filial e, se tiver departamentos, só os deles;
- gestao_frota e diretoria: todos;
- aprovar: só gestor_filial e gestao_frota (a API confere de novo pelo `pessoa_id`).
"""

import asyncio
from datetime import UTC, datetime, timedelta

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool, tool
from pydantic import BaseModel, Field

from agent.backend.base import BackendFrota, JaAprovado
from agent.backend.modelos import (
    AprovacaoChecklist,
    Chamado,
    ChecklistSemana,
    GastoCategoria,
    Pessoa,
    normalizar_placa,
)
from agent.core.checklist_semanal import hora_mt, prazo_br, prazo_da_semana
from agent.core.contexto import Contexto, Pendente
from agent.core.formato import data_br, reais

NEGADO = "Acesso negado: isto é só para gestores."
SO_QUEM_APROVA = "A aprovação de checklist é feita pelo gestor da filial ou pela gestão de frota."
NADA_EM_APROVACAO = "Não há checklist esperando aprovação."
# #127: chamados ficam com os gestores (a diretoria vê o resumo do painel, sem chamados)
SEM_CHAMADOS = "Chamados ficam com o gestor de departamento e o gestor de frota."
MAX_PLACAS = 10
CONCORRENCIA_CHAMADOS = 8
STATUS_FECHADOS = {"resolvido", "cancelado"}
CATEGORIAS_GASTO = {
    "combustivel": "combustível",
    "manutencao": "manutenção",
    "locacao": "locação",
}


class ArgVazio(BaseModel):
    pass


class ArgAprovar(BaseModel):
    placas: list[str] | None = Field(
        default=None,
        description="Placas a aprovar; vazio = todos os checklists em aprovação do escopo",
    )


def _contexto(config: RunnableConfig) -> Contexto:
    return config["configurable"]["contexto"]


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def juntar(itens: list[str]) -> str:
    """'A', 'A e B', 'A, B e C'."""
    return itens[0] if len(itens) == 1 else f"{', '.join(itens[:-1])} e {itens[-1]}"


def lista_curta(itens: list[str], sep: str = ", ") -> str:
    """No máximo 10 itens; o resto vira 'e mais N'."""
    texto = sep.join(itens[:MAX_PLACAS])
    resto = len(itens) - MAX_PLACAS
    return f"{texto} e mais {resto}" if resto > 0 else texto


def contagem(rotulo: str, itens: list[str], sep: str = ", ") -> str:
    return f"{rotulo}: {len(itens)}" + (f" ({lista_curta(itens, sep)})" if itens else "")


def primeiros_nomes(linha: ChecklistSemana) -> str:
    """LGPD: só o primeiro nome de quem usa o veículo."""
    nomes = [u.nome.split()[0] for u in linha.usuarios if u.nome.strip()]
    return ", ".join(nomes) or "sem usuário"


def atrasado_desde(c: Chamado, agora: datetime) -> datetime | None:
    """Prazo vencido do chamado aberto: `prazo_em` ou `aberto_em + sla_horas`."""
    if c.status in STATUS_FECHADOS:
        return None
    prazo = c.prazo_em
    if prazo is None and c.sla_horas is not None:
        prazo = c.aberto_em + timedelta(hours=c.sla_horas)
    if prazo is None:
        return None
    prazo = _aware(prazo)
    return prazo if prazo < agora else None


def tempo_atraso(delta: timedelta) -> str:
    if delta >= timedelta(days=1):
        dias = delta.days
        return f"{dias} dia" if dias == 1 else f"{dias} dias"
    horas = max(1, int(delta.total_seconds() // 3600))
    return f"{horas} hora" if horas == 1 else f"{horas} horas"


async def linhas_do_escopo(backend: BackendFrota, pessoa: Pessoa) -> list[ChecklistSemana]:
    if pessoa.papel != "gestor_filial":
        return await backend.checklists_semana()
    if not pessoa.departamento_ids:
        return await backend.checklists_semana(filial_id=pessoa.filial_id)
    listas = await asyncio.gather(
        *(
            backend.checklists_semana(filial_id=pessoa.filial_id, departamento=d)
            for d in pessoa.departamento_ids
        )
    )
    unicas = {linha.veiculo_id: linha for lista in listas for linha in lista}
    return list(unicas.values())


async def gasto_do_mes(
    backend: BackendFrota, pessoa: Pessoa, mes: str
) -> list[GastoCategoria] | None:
    """Soma do C3 no escopo; None se a rota não responder (404, erro ou sem a rota)."""
    filial_id = pessoa.filial_id if pessoa.papel == "gestor_filial" else None
    deps = (pessoa.departamento_ids or [None]) if filial_id else [None]
    try:
        partes = await asyncio.gather(
            *(backend.gastos_mes(mes=mes, filial_id=filial_id, departamento=d) for d in deps)
        )
    except Exception:  # noqa: BLE001 - C3 fora não pode derrubar o resumo
        return None
    if any(p is None for p in partes):
        return None
    soma: dict[str, float] = {}
    for parte in partes:
        for g in parte or []:
            soma[g.categoria] = soma.get(g.categoria, 0.0) + g.valor
    return [GastoCategoria(categoria=c, valor=v) for c, v in soma.items()]


def texto_gasto(gastos: list[GastoCategoria] | None) -> str:
    if gastos is None:
        return "Gasto do mês: indisponível no momento."
    total = sum(g.valor for g in gastos)
    partes = " · ".join(
        f"{CATEGORIAS_GASTO.get(g.categoria, g.categoria)} {reais(g.valor)}" for g in gastos
    )
    return f"Gasto do mês até hoje: {reais(total)}" + (f" ({partes})" if partes else "")


async def chamados_atrasados_de(
    backend: BackendFrota, linhas: list[ChecklistSemana], agora: datetime
) -> list[tuple[Chamado, str, datetime]]:
    """(chamado, placa, prazo vencido), do mais atrasado para o menos."""
    semaforo = asyncio.Semaphore(CONCORRENCIA_CHAMADOS)

    async def do_veiculo(linha: ChecklistSemana) -> list[tuple[Chamado, str, datetime]]:
        async with semaforo:
            chamados = await backend.chamados(veiculo_id=linha.veiculo_id)
        achados = []
        for c in chamados:
            prazo = atrasado_desde(c, agora)
            if prazo is not None:
                achados.append((c, linha.placa, prazo))
        return achados

    listas = await asyncio.gather(*(do_veiculo(linha) for linha in linhas))
    return sorted((item for lista in listas for item in lista), key=lambda item: item[2])


async def confirmar_aprovacao(backend: BackendFrota, ctx: Contexto, dados: dict) -> str:
    """Grava a aprovação confirmada (ramo `aprovacao_checklist` do confirmar_registro)."""
    aprovados, repetidos = [], []
    for i, item in enumerate(dados["itens"]):
        aprovacao = AprovacaoChecklist(
            pessoa_id=ctx.pessoa.id, origem="whatsapp", id_mensagem=f"{ctx.id_mensagem}:{i}"
        )
        try:
            await backend.aprovar_checklist(item["checklist_id"], aprovacao)
            aprovados.append(item["placa"])
        except JaAprovado:
            repetidos.append(item["placa"])
    partes = []
    if len(aprovados) == 1:
        partes.append(f"aprovado {aprovados[0]}. O veículo foi liberado.")
    elif aprovados:
        partes.append(f"aprovados {', '.join(aprovados)}. Os veículos foram liberados.")
    partes += [f"{placa} já tinha sido aprovado." for placa in repetidos]
    return " ".join(partes)


def criar_tools_gestor(backend: BackendFrota) -> list[BaseTool]:
    @tool("resumo_gestao", args_schema=ArgVazio)
    async def resumo_gestao(config: RunnableConfig) -> str:
        """Resumo de gestão (gestor de departamento, gestor de frota e diretoria): checklist
        da semana (entregues, vencendo, bloqueados, em aprovação), chamados atrasados (só para
        os gestores) e gasto do mês até hoje. Use para "resumo", "como está a filial", "status"."""
        ctx = _contexto(config)
        p = ctx.pessoa
        if not p.modo_gestor:
            return NEGADO
        agora = ctx.momento
        linhas, gastos = await asyncio.gather(
            linhas_do_escopo(backend, p), gasto_do_mes(backend, p, f"{agora:%Y-%m}")
        )
        atrasados = (
            await chamados_atrasados_de(backend, linhas, agora) if p.trata_chamados else None
        )

        def placas(status: str) -> list[str]:
            return [linha.placa for linha in linhas if linha.status == status]

        em_aprovacao = [
            f"{linha.placa}, libera às {hora_mt(linha.aprovacao_ate)}"
            if linha.aprovacao_ate
            else linha.placa
            for linha in linhas
            if linha.status == "em_aprovacao"
        ]
        if p.papel == "gestor_filial":
            escopo = ctx.filial.nome if ctx.filial else "sua filial"
            if p.departamento_ids:
                escopo += " (seus departamentos)"
        else:
            escopo = "todas as filiais"
        return "\n".join(
            [
                f"Escopo: {escopo}",
                f"Checklist da semana: entregues {len(placas('entregue'))} de {len(linhas)}"
                f" (prazo: {prazo_br(prazo_da_semana(agora))})",
                contagem("Vencem em menos de 24 h", placas("vence_24h")),
                contagem("Bloqueados", placas("bloqueado")),
                contagem("Em aprovação", em_aprovacao, sep="; "),
                *([] if atrasados is None else [f"Chamados atrasados: {len(atrasados)}"]),
                texto_gasto(gastos),
            ]
        )

    @tool("checklists_bloqueados", args_schema=ArgVazio)
    async def checklists_bloqueados(config: RunnableConfig) -> str:
        """Veículos bloqueados por checklist semanal não entregue (e os em aprovação), com
        modelo, departamento e quem usa. Só para gestores e diretoria."""
        ctx = _contexto(config)
        if not ctx.pessoa.modo_gestor:
            return NEGADO
        linhas = [
            linha
            for linha in await linhas_do_escopo(backend, ctx.pessoa)
            if linha.status in ("bloqueado", "em_aprovacao")
        ]
        if not linhas:
            return "Nenhum veículo bloqueado por checklist."
        saida = []
        for linha in sorted(linhas, key=lambda linha: (linha.status, linha.placa)):
            texto = (
                f"- {linha.placa} · {linha.modelo} · {linha.departamento or 'sem departamento'}"
                f" · {primeiros_nomes(linha)} · não entregue até {prazo_br(linha.prazo)}"
            )
            if linha.status == "em_aprovacao":
                ate = f", libera às {hora_mt(linha.aprovacao_ate)}" if linha.aprovacao_ate else ""
                texto += f" (em aprovação{ate})"
            saida.append(texto)
        return "\n".join(saida)

    @tool("chamados_atrasados", args_schema=ArgVazio)
    async def chamados_atrasados(config: RunnableConfig) -> str:
        """Chamados com o prazo (SLA) vencido nos veículos que a pessoa acompanha, do mais
        atrasado para o menos. Só para o gestor de departamento e o gestor de frota."""
        ctx = _contexto(config)
        if not ctx.pessoa.modo_gestor:
            return NEGADO
        if not ctx.pessoa.trata_chamados:
            return SEM_CHAMADOS
        agora = ctx.momento
        linhas = await linhas_do_escopo(backend, ctx.pessoa)
        atrasados = await chamados_atrasados_de(backend, linhas, agora)
        if not atrasados:
            return "Nenhum chamado atrasado."
        return "\n".join(
            f"- {c.id[:8].upper()} · {placa} · {c.categoria} · aberto em {data_br(c.aberto_em)}"
            f" · atrasado há {tempo_atraso(agora - prazo)}"
            f" · {c.responsavel or 'sem responsável'}"
            for c, placa, prazo in atrasados
        )

    @tool("aprovar_checklists", args_schema=ArgAprovar)
    async def aprovar_checklists(config: RunnableConfig, placas: list[str] | None = None) -> str:
        """Prepara a aprovação dos checklists em aprovação (entregues fora do prazo), o que
        libera o veículo na hora. Sem placas = todos do escopo. Não grava: devolve a prévia
        para a pessoa confirmar; depois do "sim", chame confirmar_registro."""
        ctx = _contexto(config)
        p = ctx.pessoa
        if not p.modo_gestor:
            return NEGADO
        if p.papel == "diretoria":
            return SO_QUEM_APROVA
        em_aprovacao = {
            linha.placa: linha
            for linha in await linhas_do_escopo(backend, p)
            if linha.status == "em_aprovacao" and linha.checklist_id
        }
        if placas:
            pedidas = list(dict.fromkeys(normalizar_placa(x) for x in placas if x.strip()))
            for placa in pedidas:
                if placa not in em_aprovacao:
                    # mesma resposta para "fora do escopo" e "não está em aprovação"
                    return (
                        f"A placa {placa} não tem checklist esperando aprovação entre os "
                        "veículos que você acompanha."
                    )
            escolhidas = [em_aprovacao[placa] for placa in pedidas]
        else:
            escolhidas = list(em_aprovacao.values())
        if not escolhidas:
            return NADA_EM_APROVACAO
        nomes = [linha.placa for linha in escolhidas]
        resumo = f"Aprovar checklist de {juntar(nomes)}"
        ctx.sessao.pendente = Pendente(
            tipo="aprovacao_checklist",
            dados={
                "itens": [
                    {"checklist_id": linha.checklist_id, "placa": linha.placa}
                    for linha in escolhidas
                ]
            },
            resumo=resumo,
            id_mensagem=ctx.id_mensagem,
        )
        pergunta = f"Confirma a aprovação do checklist de {juntar([f'*{n}*' for n in nomes])}? " + (
            "O veículo é liberado na hora."
            if len(nomes) == 1
            else "Os veículos são liberados na hora."
        )
        return (
            f"PRÉVIA, nada gravado ainda:\n{resumo}\n"
            f"Pergunte à pessoa: {pergunta}\n"
            "Só chame confirmar_registro depois que ela responder sim."
        )

    return [resumo_gestao, checklists_bloqueados, chamados_atrasados, aprovar_checklists]
