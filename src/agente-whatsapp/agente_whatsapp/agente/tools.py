"""Tools do agente: consulta e captação de dados da frota pelo backend.

Regras aplicadas aqui (não só no prompt):
- quem fala vem do `Contexto` (identificado pelo número), nunca de argumento do modelo;
- condutor vê só o próprio veículo; gestor_filial vê a filial; gestao_frota vê tudo;
- CPF/CNH só saem mascarados;
- gravações são em duas etapas (R10): a tool de captação só monta a prévia e
  `confirmar_registro` grava depois que a pessoa respondeu, com origem="whatsapp" e o
  id_mensagem da confirmação (idempotência).
"""

import unicodedata
from datetime import date, timedelta

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool, tool
from pydantic import BaseModel, Field

from agente_whatsapp.agente.contexto import Contexto, Pendente
from agente_whatsapp.agente.formato import data_br, km_br, mascarar_cnh, reais
from agente_whatsapp.backend.base import BackendFrota
from agente_whatsapp.backend.modelos import (
    Checklist,
    NovoChamado,
    NovoComprovante,
    NovoRegistroKm,
    Pessoa,
    Veiculo,
    placa_valida,
)

PRAZO_CHECKLIST = timedelta(days=7)
SALTO_KM_MAXIMO = 5_000
CONTRATOS = {"proprio": "próprio", "localiza": "Localiza", "transamerica": "Transamérica"}
STATUS_ABERTOS = {"aberto", "em_andamento", "aguardando"}


def contexto_de(config: RunnableConfig) -> Contexto:
    return config["configurable"]["contexto"]


def pode_ver(pessoa: Pessoa, veiculo: Veiculo) -> bool:
    if pessoa.papel == "gestao_frota":
        return True
    if pessoa.papel == "gestor_filial":
        return veiculo.filial_id == pessoa.filial_id
    return veiculo.condutor_id == pessoa.id


def situacao_checklist(ultimo: Checklist | None, hoje: date) -> tuple[bool, str]:
    if ultimo is None:
        return False, "nenhum checklist registrado"
    vence = ultimo.realizado_em.date() + PRAZO_CHECKLIST
    if vence >= hoje:
        return True, f"em dia (feito em {data_br(ultimo.realizado_em)}, vence {data_br(vence)})"
    return False, f"VENCIDO (último em {data_br(ultimo.realizado_em)})"


def _sem_acento(texto: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", texto.casefold()) if not unicodedata.combining(c)
    )


# ---------- schemas dos argumentos ----------


class ArgPlaca(BaseModel):
    placa: str | None = Field(
        default=None,
        description="Placa do veículo (ex. RQX1A23). Vazio = veículo da própria pessoa.",
    )


class ArgPlacaObrigatoria(BaseModel):
    placa: str = Field(description="Placa do veículo (ex. RQX1A23 ou ABC-1234)")


class ArgAbastecimentos(ArgPlaca):
    dias: int = Field(default=30, ge=1, le=180, description="Janela em dias (padrão 30)")


class ArgResumoFilial(BaseModel):
    cidade: str | None = Field(
        default=None, description="Cidade da filial. Vazio = filial da própria pessoa."
    )


class ArgRegistrarKm(ArgPlaca):
    km: int = Field(ge=0, description="Km do hodômetro, só o número (ex. 48250)")
    da_foto: bool = Field(
        default=False, description="true se o km foi lido da foto do painel enviada"
    )


class ArgAbrirChamado(ArgPlaca):
    categoria: str = Field(
        description="mecanica, eletrica, pneus, funilaria (dano/batida), vidros, documentacao, "
        "limpeza ou outro"
    )
    descricao: str = Field(min_length=3, description="Descrição curta do problema")
    prioridade: str = Field(
        default="media",
        description="baixa, media, alta ou critica (critica = veículo parado ou risco)",
    )
    anexar_foto: bool = Field(default=False, description="true para anexar a última foto enviada")


class ArgComprovante(ArgPlaca):
    observacao: str = Field(min_length=3, description="Observação ou dados lidos do comprovante")
    litros: float | None = Field(default=None, gt=0)
    valor: float | None = Field(default=None, ge=0, description="Valor em reais")
    km: int | None = Field(default=None, ge=0)
    anexar_foto: bool = Field(default=False, description="true para anexar a última foto enviada")


class ArgVazio(BaseModel):
    pass


# ---------- fábrica ----------


def criar_tools(backend: BackendFrota) -> list[BaseTool]:
    async def veiculo_alvo(ctx: Contexto, placa: str | None) -> Veiculo | str:
        pessoa = ctx.pessoa
        if not placa:
            v = await backend.veiculo_do_condutor(pessoa.id)
            if v is not None:
                return v
            if pessoa.gestor:
                return "Informe a placa do veículo que quer consultar."
            return "Não há veículo vinculado a você no sistema. Procure o gestor da filial."
        if not placa_valida(placa):
            return f"Placa inválida: {placa}. Use o formato ABC1D23 ou ABC1234."
        v = await backend.veiculo_por_placa(placa)
        if v is None or not pode_ver(pessoa, v):
            # mesma resposta para "não existe" e "sem permissão": não vaza dado
            return f"Não encontrei a placa {placa.upper()} entre os veículos que você pode ver."
        return v

    def cabecalho(v: Veiculo) -> str:
        return f"{v.marca} {v.modelo} {v.ano} · placa {v.placa} · {CONTRATOS[v.contrato]}"

    async def descrever_situacao(v: Veiculo, ctx: Contexto) -> str:
        ok, texto_ck = situacao_checklist(await backend.ultimo_checklist(v.id), ctx.hoje)
        linhas = [cabecalho(v), f"Km atual: {km_br(v.km_atual)}", f"Situação: {v.situacao}"]
        if v.capacidade_tanque_l:
            linhas.append(f"Capacidade do tanque: {v.capacidade_tanque_l:.0f} L")
        if v.cartao:
            cartao = f"Cartão Prime final {v.cartao.final}: {v.cartao.status.upper()}"
            if v.cartao.motivo:
                cartao += f" (motivo: {v.cartao.motivo})"
            linhas.append(cartao)
        else:
            linhas.append("Cartão Prime: sem cartão vinculado")
        linhas.append(f"Checklist semanal: {texto_ck}")
        if not ok:
            linhas.append("Obs.: checklist vencido pode bloquear o cartão de combustível.")
        return "\n".join(linhas)

    # ----- consulta -----

    @tool("meu_veiculo", args_schema=ArgPlaca)
    async def meu_veiculo(config: RunnableConfig, placa: str | None = None) -> str:
        """Situação do veículo: modelo, km, locadora, cartão Prime bloqueado/liberado e
        checklist semanal em dia/vencido. Sem placa = veículo da própria pessoa."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        return v if isinstance(v, str) else await descrever_situacao(v, ctx)

    @tool("buscar_veiculo", args_schema=ArgPlacaObrigatoria)
    async def buscar_veiculo(placa: str, config: RunnableConfig) -> str:
        """Busca um veículo pela placa (respeita a permissão de quem pergunta)."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        return v if isinstance(v, str) else await descrever_situacao(v, ctx)

    @tool("proximos_vencimentos", args_schema=ArgPlaca)
    async def proximos_vencimentos(config: RunnableConfig, placa: str | None = None) -> str:
        """Próximos vencimentos: revisões, checklist semanal e CNH da própria pessoa."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        linhas: list[str] = []
        if isinstance(v, str):
            if placa:
                return v
        else:
            linhas.append(cabecalho(v))
            for r in await backend.revisoes(v.id):
                if r.realizada:
                    continue
                atrasada = (r.data_prevista and r.data_prevista < ctx.hoje) or (
                    r.km_previsto and r.km_previsto <= v.km_atual
                )
                marca = "ATRASADA · " if atrasada else ""
                linha = f"- {marca}{r.descricao}: {data_br(r.data_prevista)}"
                if r.km_previsto:
                    faltam = max(0, r.km_previsto - v.km_atual)
                    linha += f" ou {km_br(r.km_previsto)} (faltam {km_br(faltam)})"
                linhas.append(linha)
            ultimo = await backend.ultimo_checklist(v.id)
            if ultimo is None:
                linhas.append("- Checklist semanal: nenhum registrado, fazer agora")
            else:
                vence = ultimo.realizado_em.date() + PRAZO_CHECKLIST
                marca = "VENCIDO · " if vence < ctx.hoje else ""
                linhas.append(f"- {marca}Checklist semanal: vence {data_br(vence)}")
        p = ctx.pessoa
        if p.cnh_validade:
            dias = (p.cnh_validade - ctx.hoje).days
            situacao = "VENCIDA" if dias < 0 else f"faltam {dias} dias"
            linhas.append(
                f"- Sua CNH {mascarar_cnh(p.cnh)}: vence {data_br(p.cnh_validade)} ({situacao})"
            )
        return "\n".join(linhas) if linhas else "Nenhum vencimento encontrado."

    @tool("abastecimentos_recentes", args_schema=ArgAbastecimentos)
    async def abastecimentos_recentes(
        config: RunnableConfig, placa: str | None = None, dias: int = 30
    ) -> str:
        """Abastecimentos do cartão Prime nos últimos dias e o consumo médio em km/L."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        lista = await backend.abastecimentos(v.id, ctx.hoje - timedelta(days=dias))
        if not lista:
            return f"{cabecalho(v)}\nNenhum abastecimento nos últimos {dias} dias."
        linhas = [cabecalho(v), f"Abastecimentos nos últimos {dias} dias:"]
        if v.capacidade_tanque_l:
            linhas.insert(1, f"Capacidade do tanque: {v.capacidade_tanque_l:.0f} L")
        for a in lista[-8:]:
            linha = (
                f"- {data_br(a.data)} {a.data:%H:%M} · {a.posto} · {a.litros:.1f} L"
                f" {a.combustivel} · {reais(a.valor)} · {km_br(a.km)}"
            )
            if a.status == "recusado":
                linha += f" · RECUSADO pelo Prime (motivo: {a.motivo_recusa or 'não informado'})"
            linhas.append(linha)
        recusados = [a for a in lista if a.status == "recusado"]
        lista = [a for a in lista if a.status == "aprovado"]
        if recusados:
            linhas.append(f"Transações recusadas (fora dos totais): {len(recusados)}")
        if not lista:
            return "\n".join(linhas)
        total_l = sum(a.litros for a in lista)
        linhas.append(f"Total: {total_l:.1f} L · {reais(sum(a.valor for a in lista))}")
        com_km = [a for a in lista if a.km is not None]
        if len(com_km) >= 2:
            rodado = com_km[-1].km - com_km[0].km  # type: ignore[operator]
            litros = sum(a.litros for a in com_km[1:])
            if rodado > 0 and litros > 0:
                linhas.append(f"Consumo médio: {rodado / litros:.1f} km/L ({km_br(rodado)})")
        return "\n".join(linhas)

    @tool("meus_chamados", args_schema=ArgPlaca)
    async def meus_chamados(config: RunnableConfig, placa: str | None = None) -> str:
        """Chamados (manutenção, danos, problemas) e o status de cada um."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str) and placa:
            return v
        achados = {c.id: c for c in await backend.chamados(aberto_por=ctx.pessoa.id)}
        if not isinstance(v, str):
            achados.update({c.id: c for c in await backend.chamados(veiculo_id=v.id)})
        if not achados:
            return "Nenhum chamado encontrado."
        linhas = []
        for c in sorted(achados.values(), key=lambda c: c.aberto_em, reverse=True)[:10]:
            resp = f" · com {c.responsavel}" if c.responsavel else ""
            linhas.append(
                f"- {data_br(c.aberto_em)} · {c.categoria} · {c.descricao} · "
                f"status {c.status}{resp}"
            )
        return "\n".join(linhas)

    @tool("minhas_multas", args_schema=ArgPlaca)
    async def minhas_multas(config: RunnableConfig, placa: str | None = None) -> str:
        """Multas do período em que a pessoa estava com o veículo (ou do veículo, p/ gestor)."""
        ctx = contexto_de(config)
        if placa:
            v = await veiculo_alvo(ctx, placa)
            if isinstance(v, str):
                return v
            if ctx.pessoa.gestor:
                multas = await backend.multas(veiculo_id=v.id)
            else:
                multas = await backend.multas(veiculo_id=v.id, condutor_id=ctx.pessoa.id)
        else:
            multas = await backend.multas(condutor_id=ctx.pessoa.id)
        if not multas:
            return "Nenhuma multa encontrada."
        linhas = []
        for m in sorted(multas, key=lambda m: m.data_infracao, reverse=True):
            prazo = f" · recurso até {data_br(m.prazo_recurso)}" if m.prazo_recurso else ""
            linhas.append(
                f"- {data_br(m.data_infracao)} · {m.descricao} · {reais(m.valor)}"
                f" · {m.status}{prazo}"
            )
        return "\n".join(linhas)

    @tool("resumo_filial", args_schema=ArgResumoFilial)
    async def resumo_filial(config: RunnableConfig, cidade: str | None = None) -> str:
        """Resumo da filial para gestores: veículos, cartões bloqueados, checklists
        vencidos, chamados abertos e revisões atrasadas. Condutores não têm acesso."""
        ctx = contexto_de(config)
        p = ctx.pessoa
        if not p.gestor:
            return "Acesso negado: o resumo da filial é só para gestores."
        filial = ctx.filial
        if cidade:
            alvo = _sem_acento(cidade)
            achada = next(
                (f for f in await backend.filiais() if _sem_acento(f.cidade) == alvo), None
            )
            if achada is None:
                return f"Não encontrei filial em {cidade}."
            if p.papel == "gestor_filial" and achada.id != p.filial_id:
                return "Acesso negado: você só pode ver a sua filial."
            filial = achada
        if filial is None:
            return "Filial não encontrada."
        veiculos = await backend.veiculos_da_filial(filial.id)
        bloqueados, ck_vencidos, rev_atrasadas, abertos = [], [], [], 0
        por_situacao: dict[str, int] = {}
        for v in veiculos:
            por_situacao[v.situacao] = por_situacao.get(v.situacao, 0) + 1
            if v.cartao and v.cartao.status == "bloqueado":
                bloqueados.append(v.placa)
            ok, _ = situacao_checklist(await backend.ultimo_checklist(v.id), ctx.hoje)
            if not ok and v.condutor_id:
                ck_vencidos.append(v.placa)
            for r in await backend.revisoes(v.id):
                if not r.realizada and (
                    (r.data_prevista and r.data_prevista < ctx.hoje)
                    or (r.km_previsto and r.km_previsto <= v.km_atual)
                ):
                    rev_atrasadas.append(v.placa)
            abertos += sum(
                1 for c in await backend.chamados(veiculo_id=v.id) if c.status in STATUS_ABERTOS
            )
        situacoes = ", ".join(f"{n} {s}" for s, n in sorted(por_situacao.items()))
        return "\n".join(
            [
                f"{filial.nome} ({filial.cidade}/{filial.uf})",
                f"Veículos: {len(veiculos)} ({situacoes or 'nenhum'})",
                f"Cartões bloqueados: {', '.join(bloqueados) or 'nenhum'}",
                f"Checklists vencidos: {', '.join(ck_vencidos) or 'nenhum'}",
                f"Revisões atrasadas: {', '.join(sorted(set(rev_atrasadas))) or 'nenhuma'}",
                f"Chamados em aberto: {abertos}",
            ]
        )

    # ----- captação (prévia + confirmação) -----

    def preparar(ctx: Contexto, tipo, dados: dict, resumo: str) -> str:
        ctx.sessao.pendente = Pendente(
            tipo=tipo, dados=dados, resumo=resumo, id_mensagem=ctx.id_mensagem
        )
        return (
            f"PRÉVIA, nada gravado ainda:\n{resumo}\n"
            "Mostre isto à pessoa e pergunte se confirma. Só chame confirmar_registro "
            "depois que ela responder sim."
        )

    def foto_se_pedida(ctx: Contexto, pedir: bool):
        return ctx.sessao.ultima_foto if pedir else None

    @tool("registrar_km", args_schema=ArgRegistrarKm)
    async def registrar_km(
        km: int, config: RunnableConfig, placa: str | None = None, da_foto: bool = False
    ) -> str:
        """Prepara o registro do km do hodômetro (digitado ou lido da foto do painel).
        Não grava: devolve a prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        if km < v.km_atual:
            return (
                f"Km {km_br(km)} é menor que o último registrado ({km_br(v.km_atual)}). "
                "Peça para a pessoa conferir o número."
            )
        if km - v.km_atual > SALTO_KM_MAXIMO:
            return (
                f"Km {km_br(km)} está {km_br(km - v.km_atual)} acima do último "
                f"({km_br(v.km_atual)}). Peça para a pessoa conferir o número."
            )
        foto = foto_se_pedida(ctx, da_foto)
        dados = {
            "veiculo_id": v.id,
            "condutor_id": ctx.pessoa.id,
            "km": km,
            "fonte": "foto" if foto else "texto",
            "foto": foto.model_dump() if foto else None,
        }
        resumo = f"Registrar km {km_br(km)} no {v.modelo} {v.placa}" + (
            " (lido da foto do painel)" if foto else ""
        )
        return preparar(ctx, "km", dados, resumo)

    @tool("abrir_chamado", args_schema=ArgAbrirChamado)
    async def abrir_chamado(
        categoria: str,
        descricao: str,
        config: RunnableConfig,
        placa: str | None = None,
        prioridade: str = "media",
        anexar_foto: bool = False,
    ) -> str:
        """Prepara a abertura de chamado para dano, defeito ou problema no veículo.
        Não grava: devolve a prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        if prioridade not in ("baixa", "media", "alta", "critica"):
            prioridade = "media"
        foto = foto_se_pedida(ctx, anexar_foto)
        dados = {
            "veiculo_id": v.id,
            "aberto_por": ctx.pessoa.id,
            "categoria": categoria.strip().lower(),
            "prioridade": prioridade,
            "descricao": descricao.strip(),
            "foto": foto.model_dump() if foto else None,
        }
        resumo = (
            f"Abrir chamado ({categoria}, prioridade {prioridade}) para {v.modelo} {v.placa}: "
            f"{descricao.strip()}" + (" · com foto" if foto else "")
        )
        return preparar(ctx, "chamado", dados, resumo)

    @tool("registrar_abastecimento", args_schema=ArgComprovante)
    async def registrar_abastecimento(
        observacao: str,
        config: RunnableConfig,
        placa: str | None = None,
        litros: float | None = None,
        valor: float | None = None,
        km: int | None = None,
        anexar_foto: bool = False,
    ) -> str:
        """Prepara o registro de comprovante ou observação de abastecimento.
        Não grava: devolve a prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        foto = foto_se_pedida(ctx, anexar_foto)
        dados = {
            "veiculo_id": v.id,
            "condutor_id": ctx.pessoa.id,
            "observacao": observacao.strip(),
            "litros": litros,
            "valor": valor,
            "km": km,
            "foto": foto.model_dump() if foto else None,
        }
        partes = [f"Comprovante de abastecimento do {v.modelo} {v.placa}: {observacao.strip()}"]
        if litros:
            partes.append(f"{litros:.1f} L")
        if valor is not None:
            partes.append(reais(valor))
        if km is not None:
            partes.append(km_br(km))
        if foto:
            partes.append("com foto")
        return preparar(ctx, "comprovante", dados, " · ".join(partes))

    @tool("confirmar_registro", args_schema=ArgVazio)
    async def confirmar_registro(config: RunnableConfig) -> str:
        """Grava o registro pendente. Use SOMENTE depois que a pessoa respondeu que confirma
        a prévia (ex.: "sim", "confirmo", "pode gravar")."""
        ctx = contexto_de(config)
        pend = ctx.sessao.pendente
        if pend is None:
            return "Não há registro pendente para confirmar."
        if pend.id_mensagem == ctx.id_mensagem:
            return (
                "A pessoa ainda não confirmou. Mostre a prévia e espere a resposta dela "
                "antes de chamar confirmar_registro."
            )
        comum = {"origem": "whatsapp", "id_mensagem": ctx.id_mensagem}
        if pend.tipo == "km":
            reg = await backend.registrar_km(NovoRegistroKm(**pend.dados, **comum))
            feito = f"Km {km_br(reg.km)} registrado."
        elif pend.tipo == "chamado":
            ch = await backend.abrir_chamado(NovoChamado(**pend.dados, **comum))
            feito = f"Chamado aberto (protocolo {ch.id[:8].upper()}), status {ch.status}."
        else:
            await backend.registrar_comprovante(NovoComprovante(**pend.dados, **comum))
            feito = "Comprovante de abastecimento registrado."
        ctx.sessao.pendente = None
        return f"GRAVADO: {feito}"

    @tool("cancelar_registro", args_schema=ArgVazio)
    async def cancelar_registro(config: RunnableConfig) -> str:
        """Descarta o registro pendente quando a pessoa não confirma ou quer corrigir."""
        ctx = contexto_de(config)
        if ctx.sessao.pendente is None:
            return "Não havia registro pendente."
        ctx.sessao.pendente = None
        return "Registro pendente descartado, nada foi gravado."

    return [
        meu_veiculo,
        buscar_veiculo,
        proximos_vencimentos,
        abastecimentos_recentes,
        meus_chamados,
        minhas_multas,
        resumo_filial,
        registrar_km,
        abrir_chamado,
        registrar_abastecimento,
        confirmar_registro,
        cancelar_registro,
    ]
