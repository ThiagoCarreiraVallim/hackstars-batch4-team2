"""Tools do agente: consulta e captação de dados da frota pelo backend.

Regras aplicadas aqui (não só no prompt):
- quem fala vem do `Contexto` (identificado pelo número), nunca de argumento do modelo;
- condutor vê só o próprio veículo; gestor_filial vê a filial; gestao_frota vê tudo;
- CPF/CNH só saem mascarados;
- gravações são em duas etapas (R10): a tool de captação só monta a prévia e
  `confirmar_registro` grava depois que a pessoa respondeu, com origem="whatsapp" e o
  id_mensagem da confirmação (idempotência);
- chamado exige foto (imagem ou documento image/*): sem ela a prévia não é montada, e o
  `confirmar_registro` confere de novo que a foto ainda está na sessão.
"""

import unicodedata
from datetime import datetime, timedelta
from typing import Literal

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool, tool
from pydantic import BaseModel, Field

from agent.backend.base import BackendFrota
from agent.backend.modelos import (
    Abastecimento,
    AtualizacaoAtendimento,
    Foto,
    NovaUtilizacao,
    NovoChamado,
    NovoChecklist,
    NovoComprovante,
    NovoRegistroKm,
    Pessoa,
    Veiculo,
    placa_valida,
)
from agent.core.checklist_semanal import hora_mt, texto_situacao
from agent.core.contexto import FUSO_MT, Contexto, Pendente, e_imagem, rotulo_midia
from agent.core.formato import data_br, km_br, mascarar_cnh, reais
from agent.core.regras import (
    MENSAGEM_PRIME,
    PADRAO,
    Anterior,
    Parametros,
    SetorFrota,
    Tentativa,
    Violacao,
    checar,
    codigo_do_texto,
    faixa_litros,
    hora,
    hora_local_fmt,
    ultimo,
)
from agent.core.tools_abastecimento import criar_tools_abastecimento
from agent.core.tools_gestor import confirmar_aprovacao, criar_tools_gestor

SALTO_KM_MAXIMO = 5_000
FOTOS_CHECKLIST = 5  # frente, lateral direita, lateral esquerda, traseira e painel
COMBUSTIVEIS_REGRA = {"gasolina", "etanol", "diesel"}
CONTRATOS = {
    "proprio": "próprio",
    "localiza": "Localiza",
    "transamerica": "Transamérica",
    "locacao_americas": "Locação Américas",
}
STATUS_ABERTOS = {"aberto", "em_andamento", "aguardando"}
# o que fotografar em cada tipo de chamado (a foto é obrigatória)
FOTO_DO_CHAMADO = {
    "funilaria": "do dano",
    "vidros": "do vidro danificado",
    "pneus": "do pneu",
    "mecanica": "da peça com problema ou do painel com a luz acesa",
    "eletrica": "da peça com problema ou do painel com a luz acesa",
    "documentacao": "do documento",
    "limpeza": "do que precisa de limpeza",
}
FOTO_PADRAO = "do problema (do dano, da peça ou do painel com a luz acesa)"
FOTO_PERDIDA = (
    "NADA GRAVADO: a foto do chamado se perdeu (o sistema reiniciou). Peça desculpas e peça a "
    "foto do problema de novo; quando ela chegar, chame abrir_chamado outra vez."
)


def contexto_de(config: RunnableConfig) -> Contexto:
    return config["configurable"]["contexto"]


def pode_ver(pessoa: Pessoa, veiculo: Veiculo) -> bool:
    if pessoa.papel == "gestao_frota":
        return True
    if pessoa.papel == "gestor_filial":
        return veiculo.filial_id == pessoa.filial_id
    return veiculo.condutor_id == pessoa.id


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
        description="baixa, media, alta ou critica (critica = acidente, pessoa ferida, veículo "
        "parado na estrada ou outro risco)",
    )
    sem_foto: bool = Field(
        default=False,
        description="true se a pessoa disse que não consegue mandar foto agora",
    )
    urgente: bool = Field(
        default=False,
        description="true = acidente, pessoa ferida, veículo parado na estrada ou outro risco",
    )


class ArgComprovante(ArgPlaca):
    observacao: str = Field(min_length=3, description="Observação ou dados lidos do comprovante")
    litros: float | None = Field(default=None, gt=0)
    valor: float | None = Field(default=None, ge=0, description="Valor em reais")
    km: int | None = Field(default=None, ge=0)
    anexar_foto: bool = Field(default=False, description="true para anexar a última foto enviada")


class ArgVazio(BaseModel):
    pass


class ArgChecarAbastecimento(ArgPlaca):
    litros: float | None = Field(default=None, gt=0, description="Litros que pretende abastecer")
    km: int | None = Field(default=None, ge=0, description="Km do painel agora, se a pessoa disse")
    combustivel: str | None = Field(
        default=None, description="gasolina, etanol ou diesel (vazio = o do cadastro)"
    )


class ArgEncaminhar(ArgPlaca):
    motivo: str = Field(min_length=3, description="O que o setor precisa resolver, em uma frase")
    posto: str | None = Field(default=None, description="Nome do posto onde a pessoa está")
    cidade: str | None = Field(default=None, description="Município do posto")
    mensagem_maquininha: str | None = Field(
        default=None, description="Mensagem do bloqueio, se não veio do Prime"
    )
    urgente: bool = Field(default=False, description="true = veículo parado / sem combustível")


class ArgAtendimento(BaseModel):
    assunto: str | None = Field(default=None, description="Assunto curto (ex. bloqueio no posto)")
    categoria: str | None = Field(
        default=None,
        description="abastecimento, bloqueio, checklist, utilizacao, manutencao, dano, multa, "
        "documentacao, consulta ou outro",
    )
    prioridade: str | None = Field(default=None, description="baixa, media, alta ou critica")
    resumo: str | None = Field(default=None, description="Resumo do caso em 1 ou 2 frases")
    resolvido: bool = Field(default=False, description="true quando o assunto foi resolvido")


class ArgChecklist(ArgPlaca):
    itens_com_problema: list[str] = Field(
        default_factory=list,
        description="Só os itens COM problema, com o lado quando houver (ex. 'farol esquerdo', "
        "'pneu dianteiro direito careca'). Vazio = tudo ok.",
    )
    observacoes: str | None = Field(default=None, description="Avarias e observações livres")
    km: int | None = Field(default=None, ge=0, description="Km lido na foto do painel")


class ArgUtilizacao(ArgPlaca):
    tipo: Literal["saida", "retorno"] = Field(description="saida = peguei; retorno = devolvi")
    km: int = Field(ge=0, description="Km do hodômetro")
    combustivel: Literal["R", "1/4", "1/2", "3/4", "C"] = Field(
        description="Nível do tanque: R (reserva), 1/4, 1/2, 3/4 ou C (cheio)"
    )
    itinerario: str | None = Field(default=None, description="Para onde vai (só na saída)")
    finalidade: str | None = Field(default=None, description="Para quê (só na saída)")
    passageiros: int | None = Field(default=None, ge=0, le=8, description="Nº de passageiros")


def _mt(dt: datetime) -> datetime:
    return dt.astimezone(FUSO_MT)


def _anteriores(lista: list[Abastecimento]) -> list[Anterior]:
    return [Anterior(_mt(a.data), a.litros, a.km) for a in lista if a.status == "aprovado"]


def _quando(dt: datetime, agora: datetime) -> str:
    dt = _mt(dt)
    if dt.date() == agora.date():
        return f"hoje às {hora(dt)}"
    if dt.date() == agora.date() + timedelta(days=1):
        return f"amanhã às {hora(dt)}"
    return f"{data_br(dt)} às {hora(dt)}"


def _violacoes_texto(vs: list[Violacao], agora: datetime) -> list[str]:
    linhas = []
    for v in vs:
        linhas.append(f"- {v.mensagem_prime}: {v.explicacao} O que fazer: {v.o_que_fazer}")
        if v.libera_em:
            linhas.append(f"  Libera sozinho {_quando(v.libera_em, agora)}.")
        if v.acionar_frota:
            linhas.append(
                "  Se a pessoa confirmar que os dados estão certos: encaminhar_setor_frota."
            )
    return linhas


# ---------- fábrica ----------


def criar_tools(
    backend: BackendFrota,
    parametros: Parametros = PADRAO,
    setor: SetorFrota | None = None,
) -> list[BaseTool]:
    setor = setor or SetorFrota()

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
        contrato = CONTRATOS.get(v.contrato or "", "contrato não informado")
        ano = f" {v.ano}" if v.ano else ""
        return f"{v.marca} {v.modelo}{ano} · placa {v.placa} · {contrato}"

    async def checklist_da_semana(v: Veiculo) -> str:
        # status do C2 (prazo sexta 17h), calculado pela API
        linhas = await backend.checklists_semana(veiculo_id=v.id)
        return texto_situacao(linhas[0]) if linhas else "sem informação no momento"

    async def descrever_situacao(v: Veiculo, ctx: Contexto) -> str:
        texto_ck = await checklist_da_semana(v)
        linhas = [cabecalho(v), f"Km atual: {km_br(v.km_atual)}", f"Situação: {v.situacao}"]
        tanque = parametros.tanque(v.modelo, v.capacidade_tanque_l)
        if tanque:
            linhas.append(f"Capacidade do tanque: {tanque:.0f} L")
        if v.combustivel:
            linhas.append(f"Combustível: {v.combustivel}")
        if v.cartao:
            cartao = f"Cartão Prime final {v.cartao.final}: {v.cartao.status.upper()}"
            if v.cartao.motivo:
                cartao += f" (motivo: {v.cartao.motivo})"
            linhas.append(cartao)
        else:
            linhas.append("Cartão Prime: sem cartão vinculado")
        linhas.append(f"Checklist semanal: {texto_ck}")
        return "\n".join(linhas)

    # ----- consulta -----

    @tool("meu_veiculo", args_schema=ArgPlaca)
    async def meu_veiculo(config: RunnableConfig, placa: str | None = None) -> str:
        """Situação do veículo: modelo, km, locadora, cartão Prime bloqueado/liberado e
        status do checklist semanal (prazo sexta 17h). Sem placa = veículo da própria pessoa."""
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
            linhas.append(f"- Checklist semanal: {await checklist_da_semana(v)}")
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
                motivo = a.mensagem_prime or a.motivo_recusa or "não informado"
                linha += f" · RECUSADO pelo Prime ({motivo})"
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
        semana = {
            c.veiculo_id: c.status for c in await backend.checklists_semana(filial_id=filial.id)
        }
        bloqueados, ck_vencidos, rev_atrasadas, abertos = [], [], [], 0
        por_situacao: dict[str, int] = {}
        for v in veiculos:
            por_situacao[v.situacao] = por_situacao.get(v.situacao, 0) + 1
            if v.cartao and v.cartao.status == "bloqueado":
                bloqueados.append(v.placa)
            if semana.get(v.id) == "bloqueado":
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
                f"Checklists bloqueados: {', '.join(ck_vencidos) or 'nenhum'}",
                f"Revisões atrasadas: {', '.join(sorted(set(rev_atrasadas))) or 'nenhuma'}",
                f"Chamados em aberto: {abertos}",
            ]
        )

    # ----- abastecimento: regras do Prime -----

    async def historico(v: Veiculo, ctx: Contexto) -> list[Abastecimento]:
        return await backend.abastecimentos(v.id, ctx.hoje - timedelta(days=30))

    @tool("diagnosticar_bloqueio", args_schema=ArgPlaca)
    async def diagnosticar_bloqueio(config: RunnableConfig, placa: str | None = None) -> str:
        """Explica por que o abastecimento foi barrado: lê a última transação recusada no
        Prime (com a mensagem da maquininha), recalcula as 6 regras com os números e diz o
        que fazer. Use quando a pessoa disser que deu bloqueio, recusou ou não passou."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        agora = ctx.momento
        lista = await historico(v, ctx)
        tanque = parametros.tanque(v.modelo, v.capacidade_tanque_l)
        recentes = [
            a for a in lista if a.status == "recusado" and _mt(a.data) >= agora - timedelta(days=2)
        ]
        cartao = ""
        if v.cartao and v.cartao.status == "bloqueado":
            cartao = f"Cartão final {v.cartao.final} BLOQUEADO (motivo: {v.cartao.motivo or '-'})."
        if not recentes:
            linhas = [
                f"{cabecalho(v)}",
                "Nenhuma transação recusada no Prime nas últimas 48 h para este veículo.",
            ]
            if cartao:
                linhas.append(cartao)
                if "checklist" in (v.cartao.motivo or ""):  # type: ignore[union-attr]
                    linhas.append(
                        "Fazer o checklist semanal pelo WhatsApp libera o cartão na hora."
                    )
            else:
                linhas.append(
                    "Pergunte o que apareceu na maquininha e confira com checar_antes_de_abastecer."
                )
            return "\n".join(linhas)

        a = recentes[-1]
        quando = _mt(a.data)
        anteriores = [x for x in _anteriores(lista) if x.quando < quando]
        combustivel = a.combustivel if a.combustivel in COMBUSTIVEIS_REGRA else v.combustivel
        violacoes = checar(
            Tentativa(quando, a.litros, a.km, combustivel),
            anteriores,
            modelo=v.modelo,
            tanque=tanque,
            p=parametros,
        )
        codigo = a.codigo_bloqueio or codigo_do_texto(a.mensagem_prime or a.motivo_recusa)
        principal = next((x for x in violacoes if x.codigo == codigo), None)
        outras = [x for x in violacoes if x is not principal]
        mensagem = a.mensagem_prime or (MENSAGEM_PRIME.get(codigo, "") if codigo else "")
        linhas = [
            cabecalho(v),
            f"Transação recusada {_quando(quando, agora)} · {a.posto}"
            f"{f' ({a.cidade})' if a.cidade else ''} · {a.litros:g} L {a.combustivel}"
            f" · km informado {km_br(a.km)}",
            f"Mensagem na maquininha: {mensagem or 'não informada pelo Prime'}",
        ]
        if principal:
            linhas.append(f"Causa: {principal.explicacao}")
            linhas.append(f"O que fazer: {principal.o_que_fazer}")
            if principal.libera_em:
                linhas.append(f"Libera sozinho {_quando(principal.libera_em, agora)}.")
        elif a.motivo_recusa:
            linhas.append(f"Motivo informado pelo Prime: {a.motivo_recusa}")
        ant = ultimo(anteriores, quando)
        if ant and ant.km is not None and a.km is not None and a.km >= ant.km:
            rodado = a.km - ant.km
            faixa = faixa_litros(rodado, combustivel, tanque, parametros)
            if faixa:
                linhas.append(
                    f"RECOMENDAÇÃO ÚNICA para a pessoa: refazer com {faixa[0]} a {faixa[1]} L "
                    f"(desde o último abastecimento, em {km_br(ant.km)}, foram {km_br(rodado)}; "
                    "essa faixa cabe no tanque e passa na média). Dê só esta faixa."
                )
        if outras:
            linhas.append("Com esses números também travaria em:")
            linhas.extend(_violacoes_texto(outras, agora))
        if principal and principal.acionar_frota:
            linhas.append(
                "Se a pessoa confirmar que o km e os litros estão certos: encaminhar_setor_frota."
            )
        tentativas = len([x for x in recentes if _mt(x.data).date() == quando.date()])
        if tentativas > 1:
            linhas.append(f"Tentativas recusadas nesse dia: {tentativas}.")
        if cartao:
            linhas.append(cartao)
        linhas.append("Lembrete: deixar pendurado/fiado no posto é proibido pela empresa.")
        return "\n".join(linhas)

    @tool("checar_antes_de_abastecer", args_schema=ArgChecarAbastecimento)
    async def checar_antes_de_abastecer(
        config: RunnableConfig,
        placa: str | None = None,
        litros: float | None = None,
        km: int | None = None,
        combustivel: str | None = None,
    ) -> str:
        """Confere AGORA as 6 regras do Prime antes de a pessoa abastecer (horário, intervalo
        de 2 h, 3 por dia, tanque, km e média km/l) e diz o limite de litros. Use quando a
        pessoa disser que vai abastecer ou perguntar se pode."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        agora = ctx.momento
        lista = await historico(v, ctx)
        anteriores = _anteriores(lista)
        tanque = parametros.tanque(v.modelo, v.capacidade_tanque_l)
        comb = (combustivel or "").strip().lower() or (
            v.combustivel if v.combustivel in COMBUSTIVEIS_REGRA else None
        )
        violacoes = checar(
            Tentativa(agora, litros, km, comb),
            anteriores,
            modelo=v.modelo,
            tanque=tanque,
            p=parametros,
        )
        ant = ultimo(anteriores, agora)
        hoje = [x for x in anteriores if x.quando.date() == agora.date()]
        linhas = [cabecalho(v), f"Agora: {hora(agora)} ({data_br(agora)})"]
        if violacoes:
            linhas.append("NÃO passa agora:")
            linhas.extend(_violacoes_texto(violacoes, agora))
        else:
            linhas.append(f"Pode abastecer (liberado até as {hora_local_fmt(parametros.fim)}).")
        if tanque:
            linhas.append(f"Máximo pelo tanque: {tanque:.0f} L")
        if ant and ant.km is not None:
            linhas.append(
                f"Último abastecimento: {_quando(ant.quando, agora)}, {km_br(ant.km)}. "
                "Informar o km exato do painel, sem arredondar."
            )
            if km is not None and km >= ant.km and litros is None:
                faixa = faixa_litros(km - ant.km, comb, tanque, parametros)
                if faixa:
                    linhas.append(f"Com esse km, a média passa com {faixa[0]} a {faixa[1]} L.")
        if v.combustivel == "flex" and not comb:
            linhas.append(
                "Veículo flex: a faixa de média depende do combustível (gasolina 9–13 km/l, "
                "etanol 6–12 km/l)."
            )
        linhas.append(f"Abastecimentos hoje: {len(hoje)} de {parametros.max_por_dia}")
        if v.cartao and v.cartao.status == "bloqueado":
            linhas.append(
                f"ATENÇÃO: cartão final {v.cartao.final} BLOQUEADO ({v.cartao.motivo or '-'})."
            )
        return "\n".join(linhas)

    # ----- OS do atendimento (silenciosa) -----

    @tool("atualizar_atendimento", args_schema=ArgAtendimento)
    async def atualizar_atendimento(
        config: RunnableConfig,
        assunto: str | None = None,
        categoria: str | None = None,
        prioridade: str | None = None,
        resumo: str | None = None,
        resolvido: bool = False,
    ) -> str:
        """Atualiza em silêncio a OS deste atendimento (assunto, categoria, prioridade,
        resumo, resolvido). Chame assim que entender o assunto e quando ele for resolvido.
        Não comente isso com a pessoa."""
        ctx = contexto_de(config)
        if ctx.atendimento_id is None:
            return "Sem OS ativa neste atendimento; siga a conversa normalmente."
        mudanca = AtualizacaoAtendimento(
            assunto=assunto,
            categoria=categoria.strip().lower() if categoria else None,
            prioridade=prioridade if prioridade in ("baixa", "media", "alta", "critica") else None,
            resumo=resumo,
            situacao="resolvido" if resolvido else "em_andamento",
        )
        await backend.atualizar_atendimento(ctx.atendimento_id, mudanca)
        return "OS atualizada. Não mencione isso à pessoa."

    @tool("encaminhar_setor_frota", args_schema=ArgEncaminhar)
    async def encaminhar_setor_frota(
        motivo: str,
        config: RunnableConfig,
        placa: str | None = None,
        posto: str | None = None,
        cidade: str | None = None,
        mensagem_maquininha: str | None = None,
        urgente: bool = False,
    ) -> str:
        """Passa o caso para o setor de frotas (fila do gestor) com placa, posto e mensagem
        do bloqueio. Use quando só o setor resolve: média travada com km certo, necessidade
        da operação, emergência fora do horário."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        agora = ctx.momento
        partes = [f"Placa {v.placa}", motivo.strip()]
        if posto:
            partes.append(f"posto {posto}{f' ({cidade})' if cidade else ''}")
        if mensagem_maquininha:
            partes.append(f"maquininha: {mensagem_maquininha}")
        resumo = " · ".join(partes)
        if ctx.atendimento_id:
            await backend.atualizar_atendimento(
                ctx.atendimento_id,
                AtualizacaoAtendimento(
                    situacao="encaminhado",
                    prioridade="critica" if urgente else "alta",
                    resumo=resumo,
                    categoria="bloqueio" if mensagem_maquininha or "bloq" in motivo else None,
                ),
            )
        linhas = [f"Encaminhado ao setor de frotas: {resumo}"]
        if setor.atendendo(agora):
            linhas.append("O setor está em horário de atendimento agora.")
        else:
            linhas.append(
                f"O setor está fora do horário ({setor.horario_texto()}); volta "
                f"{_quando(setor.proximo_turno(agora), agora)}."
            )
        if setor.contato:
            linhas.append(f"Contato direto do setor de frotas (para urgência): {setor.contato}")
        if not posto:
            linhas.append("Falta o posto (nome e município): pergunte e encaminhe de novo.")
        return "\n".join(linhas)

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

    def pedir_foto_chamado(ctx: Contexto, categoria: str, sem_foto: bool, urgente: bool) -> str:
        """Chamado sem foto não é preparado: devolve ao modelo o que dizer à pessoa."""
        if sem_foto:
            linhas = [
                "CHAMADO NÃO ABERTO: sem foto não dá para abrir chamado. Diga à pessoa, com "
                "educação, que o chamado é aberto assim que ela mandar a foto por aqui."
            ]
            if urgente:
                if setor.contato:
                    linhas.append(
                        "É urgente ou há risco: passe o contato do setor de frotas para ela "
                        f"ligar agora: {setor.contato} (atendimento {setor.horario_texto()})."
                    )
                else:
                    linhas.append(
                        "É urgente ou há risco e não há telefone do setor configurado: chame "
                        "encaminhar_setor_frota com urgente=true."
                    )
            else:
                linhas.append("Não insista nem peça outra coisa.")
            return "\n".join(linhas)
        alvo = FOTO_DO_CHAMADO.get(categoria.strip().lower(), FOTO_PADRAO)
        linhas = [
            "CHAMADO NÃO PREPARADO: falta a foto. Todo chamado precisa de pelo menos uma foto.",
            f"Peça à pessoa, de forma educada e curta, uma foto {alvo}. Não peça mais nada "
            "nesta mensagem. Quando a foto chegar, chame abrir_chamado de novo.",
        ]
        if ctx.midia is not None and not e_imagem(ctx.midia):
            linhas.append(
                f"A pessoa mandou {rotulo_midia(ctx.midia)}, que não vale como foto: explique "
                "isso em poucas palavras ao pedir a foto."
            )
        elif ctx.midia is not None:
            linhas.append("A imagem enviada não chegou: peça para mandar de novo.")
        linhas.append(
            "Se a pessoa disser que não consegue mandar foto agora, chame abrir_chamado com "
            "sem_foto=true (e urgente=true se houver acidente, pessoa ferida, veículo parado na "
            "estrada ou outro risco)."
        )
        return "\n".join(linhas)

    @tool("abrir_chamado", args_schema=ArgAbrirChamado)
    async def abrir_chamado(
        categoria: str,
        descricao: str,
        config: RunnableConfig,
        placa: str | None = None,
        prioridade: str = "media",
        sem_foto: bool = False,
        urgente: bool = False,
    ) -> str:
        """Prepara a abertura de chamado para dano, defeito ou problema no veículo. Exige
        foto: usa a última imagem enviada nesta conversa; sem ela, diz como pedir a foto.
        Não grava: devolve a prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        if prioridade not in ("baixa", "media", "alta", "critica"):
            prioridade = "media"
        foto = ctx.sessao.ultima_foto
        if foto is None:
            return pedir_foto_chamado(ctx, categoria, sem_foto, urgente or prioridade == "critica")
        dados = {
            "veiculo_id": v.id,
            "aberto_por": ctx.pessoa.id,
            "categoria": categoria.strip().lower(),
            "prioridade": prioridade,
            "descricao": descricao.strip(),
            # só o hash vai para o estado (checkpoint); a imagem fica na sessão até o "sim"
            "foto_sha256": foto.sha256,
        }
        resumo = (
            f"Abrir chamado ({categoria}, prioridade {prioridade}) para {v.modelo} {v.placa}: "
            f"{descricao.strip()} · com foto"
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

    @tool("registrar_checklist", args_schema=ArgChecklist)
    async def registrar_checklist(
        config: RunnableConfig,
        placa: str | None = None,
        itens_com_problema: list[str] | None = None,
        observacoes: str | None = None,
        km: int | None = None,
    ) -> str:
        """Prepara o checklist semanal (Parte A) com as fotos já recebidas nesta conversa
        (frente, lateral direita, lateral esquerda, traseira e painel) e os itens com
        problema. Não grava: devolve a prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        fotos = len(ctx.sessao.fotos)
        if fotos < FOTOS_CHECKLIST:
            return (
                f"Recebi {fotos} de {FOTOS_CHECKLIST} fotos. Faltam fotos: o checklist pede "
                "frente, lateral direita, lateral esquerda, traseira e painel (hodômetro e "
                "combustível). Peça as que faltam, uma de cada vez."
            )
        if km is not None and km < v.km_atual:
            return (
                f"Km {km_br(km)} é menor que o último registrado ({km_br(v.km_atual)}). "
                "Peça para a pessoa conferir o painel."
            )
        itens = [i.strip() for i in (itens_com_problema or []) if i.strip()]
        dados = {
            "veiculo_id": v.id,
            "condutor_id": ctx.pessoa.id,
            "km": km,
            "itens_nok": itens,
            "observacoes": (observacoes or "").strip() or None,
            "qtd_fotos": min(fotos, 8),
        }
        resumo = (
            f"Checklist semanal do {v.modelo} {v.placa}: {fotos} fotos"
            + (f" · {km_br(km)}" if km is not None else "")
            + (f" · com problema: {', '.join(itens)}" if itens else " · tudo ok")
            + (f" · obs.: {dados['observacoes']}" if dados["observacoes"] else "")
        )
        return preparar(ctx, "checklist", dados, resumo)

    @tool("registrar_utilizacao", args_schema=ArgUtilizacao)
    async def registrar_utilizacao(
        tipo: Literal["saida", "retorno"],
        km: int,
        combustivel: Literal["R", "1/4", "1/2", "3/4", "C"],
        config: RunnableConfig,
        placa: str | None = None,
        itinerario: str | None = None,
        finalidade: str | None = None,
        passageiros: int | None = None,
    ) -> str:
        """Prepara o "peguei" (saída) ou "devolvi" (retorno) do veículo: km, nível de
        combustível e, na saída, itinerário, finalidade e passageiros. Não grava: devolve a
        prévia para a pessoa confirmar."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        if km < v.km_atual or km - v.km_atual > SALTO_KM_MAXIMO:
            return (
                f"Km {km_br(km)} não bate com o último registrado ({km_br(v.km_atual)}). "
                "Peça para a pessoa conferir o painel."
            )
        if tipo == "saida" and not (itinerario and finalidade):
            return "Na saída falta itinerário e/ou finalidade: pergunte (um de cada vez)."
        dados = {
            "veiculo_id": v.id,
            "condutor_id": ctx.pessoa.id,
            "tipo": tipo,
            "km": km,
            "combustivel": combustivel,
            "itinerario": itinerario,
            "finalidade": finalidade,
            "passageiros": passageiros,
        }
        rotulo = "Saída (peguei)" if tipo == "saida" else "Retorno (devolvi)"
        partes = [f"{rotulo} do {v.modelo} {v.placa}", km_br(km), f"tanque {combustivel}"]
        if itinerario:
            partes.append(f"destino {itinerario}")
        if finalidade:
            partes.append(finalidade)
        if passageiros is not None:
            partes.append(f"{passageiros} passageiro(s)")
        return preparar(ctx, "utilizacao", dados, " · ".join(partes))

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
        comum = {
            "origem": "whatsapp",
            "id_mensagem": ctx.id_mensagem,
            "atendimento_id": ctx.atendimento_id,
        }
        if pend.tipo == "km":
            reg = await backend.registrar_km(NovoRegistroKm(**pend.dados, **comum))
            feito = f"Km {km_br(reg.km)} registrado."
        elif pend.tipo == "chamado":
            dados = dict(pend.dados)
            sha = dados.pop("foto_sha256", None)
            antiga = dados.pop("foto", None)  # prévia feita antes da foto obrigatória
            if sha:
                foto = ctx.sessao.foto_por_sha256(sha)
            else:
                foto = Foto.model_validate(antiga) if antiga else None
            if foto is None:
                ctx.sessao.pendente = None
                return FOTO_PERDIDA
            ch = await backend.abrir_chamado(NovoChamado(**dados, foto=foto, **comum))
            feito = f"Chamado aberto (protocolo {ch.id[:8].upper()}), status {ch.status}."
        elif pend.tipo == "checklist":
            dados = dict(pend.dados)
            qtd = dados.pop("qtd_fotos", 0)
            fotos = ctx.sessao.fotos[-qtd:] if qtd else []
            if len(fotos) < qtd:
                ctx.sessao.pendente = None
                return (
                    "As fotos do checklist se perderam (o sistema reiniciou). Peça desculpas e "
                    "peça as 5 fotos de novo."
                )
            ck = await backend.registrar_checklist(NovoChecklist(**dados, fotos=fotos, **comum))
            ctx.sessao.fotos = []
            # as fotos do checklist já foram usadas: chamado de item com problema pede foto nova
            ctx.sessao.ultima_foto = None
            if ck.prazo_situacao == "em_aprovacao" and ck.aprovacao_ate:
                feito = (
                    "Checklist recebido fora do prazo: fica em aprovação e o veículo é liberado "
                    f"automaticamente até {hora_mt(ck.aprovacao_ate)}, ou antes, se o gestor "
                    "aprovar."
                )
            else:
                feito = (
                    "Checklist semanal registrado e liberado na hora (se o cartão estava "
                    "travado por checklist vencido, já foi liberado)."
                )
            if dados.get("itens_nok"):
                feito += (
                    " Itens com problema: ofereça abrir chamado para cada um; o chamado exige "
                    "uma foto do item com problema."
                )
        elif pend.tipo == "aprovacao_checklist":
            feito = await confirmar_aprovacao(backend, ctx, pend.dados)
        elif pend.tipo == "utilizacao":
            await backend.registrar_utilizacao(NovaUtilizacao(**pend.dados, **comum))
            feito = (
                "Saída registrada." if pend.dados.get("tipo") == "saida" else "Retorno registrado."
            )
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
        diagnosticar_bloqueio,
        checar_antes_de_abastecer,
        atualizar_atendimento,
        encaminhar_setor_frota,
        registrar_km,
        abrir_chamado,
        registrar_abastecimento,
        registrar_checklist,
        registrar_utilizacao,
        confirmar_registro,
        cancelar_registro,
        *criar_tools_gestor(backend),
        *criar_tools_abastecimento(backend, parametros),
    ]
