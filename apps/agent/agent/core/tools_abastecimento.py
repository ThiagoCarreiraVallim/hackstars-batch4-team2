"""Tools de abastecimento: cota (veículo no Prime e pessoa em litros/mês), postos mais
baratos da rede do Prime com rota e regras de abastecimento vigentes.

- a cota pessoal é sempre a de quem fala (`ctx.pessoa`), nunca a de outra pessoa;
- veículo por placa respeita a mesma permissão de `tools.pode_ver`;
- postos e preços vêm da rede do Prime (GET /postos); a ordem é só por preço na cidade.
"""

from datetime import datetime, timedelta
from urllib.parse import quote

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool, tool
from pydantic import BaseModel, Field

from agent.backend.base import BackendFrota
from agent.backend.modelos import CotaPessoa, Posto, PrimeVeiculo, Veiculo, placa_valida
from agent.core.contexto import FUSO_MT, Contexto
from agent.core.formato import reais
from agent.core.regras import PADRAO, Parametros

MESES = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
]
PRODUTOS = {
    "gasolina": "Gasolina",
    "etanol": "Etanol",
    "diesel": "Diesel",
    "diesel_s10": "Diesel S10",
}
# combustível do veículo -> produtos do posto que servem (o mais barato ganha)
PRODUTOS_DO_COMBUSTIVEL = {
    "gasolina": ("gasolina",),
    "etanol": ("etanol",),
    "diesel": ("diesel_s10", "diesel"),
}
CIDADE_VAZIA = {"", "nao informada", "não informada"}
JANELA_CIDADE = timedelta(days=60)
LIMITE_ETANOL = 0.70  # etanol compensa até 70 % do preço da gasolina
MAPS = "https://www.google.com/maps/dir/?api=1&destination="
KM_EXATO = "Informe o km exato do painel, sem arredondar."
PENDURADO = "Deixar abastecimento pendurado no posto é proibido pela empresa."


class ArgPlaca(BaseModel):
    placa: str | None = Field(
        default=None,
        description="Placa do veículo (ex. RQX1A23). Vazio = veículo da própria pessoa.",
    )


class ArgPostos(ArgPlaca):
    cidade: str | None = Field(
        default=None, description="Cidade onde a pessoa está. Vazio = cidade da filial."
    )
    combustivel: str | None = Field(
        default=None,
        description="gasolina, etanol ou diesel: só se o veículo não tiver combustível cadastrado.",
    )


def litros_br(valor: float) -> str:
    """85.4 -> '85,4'; 120.0 -> '120'."""
    return f"{valor:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def _dia_hora(dt: datetime) -> tuple[str, str]:
    local = dt.astimezone(FUSO_MT) if dt.tzinfo else dt
    return local.strftime("%d/%m"), local.strftime("%H:%M")


def _mes(ctx: Contexto) -> str:
    return ctx.momento.astimezone(FUSO_MT).strftime("%Y-%m")


def texto_cota_veiculo(v: Veiculo) -> str:
    prime: PrimeVeiculo | None = v.prime
    if prime is None or prime.saldo_contratado is None:
        return "O Prime não informou o saldo deste veículo."
    if prime.saldo_contratado == 0:
        return f"O veículo *{v.placa}* não tem limite de saldo no Prime."
    if prime.saldo_restante is None:
        return "O Prime não informou o saldo deste veículo."
    texto = (
        f"Cota do veículo *{v.placa}* no Prime: {reais(prime.saldo_contratado)} contratados, "
        f"*{reais(max(0.0, prime.saldo_restante))}* restantes no ciclo"
    )
    if prime.atualizado_em:
        dia, hora_ = _dia_hora(prime.atualizado_em)
        texto += f" (atualizado em {dia} às {hora_})"
    return texto + "."


def texto_cota_pessoa(cota: CotaPessoa | None) -> str:
    if cota is None or cota.situacao == "sem_cota" or cota.cota_litros_mes is None:
        return "Você não tem cota pessoal de litros cadastrada."
    nome_mes = MESES[int(cota.mes[5:7]) - 1]
    linhas = [
        f"Sua cota de {nome_mes}: {litros_br(cota.cota_litros_mes)} L. "
        f"Já usou {litros_br(cota.consumido_litros)} L e restam "
        f"*{litros_br(cota.restante_litros or 0)} L*."
    ]
    if cota.situacao == "atencao":
        linhas.append("Atenção: você já usou mais de 80 % da cota.")
    elif cota.situacao == "esgotada":
        linhas.append("Sua cota do mês acabou. Fale com o gestor da filial antes de abastecer.")
    return "\n".join(linhas)


def link_rota(posto: Posto) -> str:
    if posto.latitude is not None and posto.longitude is not None:
        return f"{MAPS}{posto.latitude},{posto.longitude}"
    partes = [posto.endereco or posto.nome, posto.cidade, posto.uf]
    return MAPS + quote(", ".join(p for p in partes if p))


def linha_posto(n: int, posto: Posto, produto: str) -> str:
    preco = posto.preco(produto)
    assert preco is not None
    local = ", ".join(p for p in (posto.endereco, posto.bairro) if p)
    dia, _ = _dia_hora(preco.atualizado_em)
    partes = [posto.nome, *([local] if local else [])]
    return (
        f"{n}) {' · '.join(partes)} · {PRODUTOS[produto]} *{reais(preco.preco)}* "
        f"(preço de {dia}) · rota: {link_rota(posto)}"
    )


def _intervalo(minutos: int) -> str:
    h, m = divmod(minutos, 60)
    if h and m:
        return f"{h} h {m} min"
    return f"{h} h" if h else f"{m} min"


def criar_tools_abastecimento(
    backend: BackendFrota, parametros: Parametros = PADRAO
) -> list[BaseTool]:
    # import aqui: tools.py importa este módulo
    from agent.core.tools import contexto_de, pode_ver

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
            return f"Não encontrei a placa {placa.upper()} entre os veículos que você pode ver."
        return v

    async def cota_propria(ctx: Contexto) -> CotaPessoa | None:
        return await backend.cota_pessoa(ctx.pessoa.id, _mes(ctx))

    @tool("minha_cota", args_schema=ArgPlaca)
    async def minha_cota(config: RunnableConfig, placa: str | None = None) -> str:
        """Cota de combustível: saldo do cartão do veículo no Prime (R$) e a cota pessoal de
        litros do mês de quem fala. Use para "minha cota", "quanto ainda posso abastecer",
        "saldo do cartão"."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        linhas: list[str] = []
        if isinstance(v, str):
            if placa:
                return v
            linhas.append(v)
        else:
            linhas.append(texto_cota_veiculo(v))
        # a cota pessoal é só de quem fala: veículo de outra pessoa = só a cota do veículo
        if not placa or (not isinstance(v, str) and v.condutor_id == ctx.pessoa.id):
            linhas.append(texto_cota_pessoa(await cota_propria(ctx)))
        return "\n".join(linhas)

    async def cidade_de(v: Veiculo, ctx: Contexto, cidade: str | None) -> str | None:
        if cidade and cidade.strip():
            return cidade.strip()
        filial = await backend.filial(v.filial_id)
        if filial and filial.cidade.strip().casefold() not in CIDADE_VAZIA:
            return filial.cidade.strip()
        desde = ctx.hoje - JANELA_CIDADE
        aprovados = [
            a
            for a in await backend.abastecimentos(v.id, desde)
            if a.status == "aprovado" and a.cidade and a.cidade.strip()
        ]
        if aprovados:
            return max(aprovados, key=lambda a: a.data).cidade.strip()  # type: ignore[union-attr]
        return None

    async def mais_baratos(produtos: tuple[str, ...], cidade: str) -> list[tuple[Posto, str]]:
        """Por posto, o produto mais barato entre `produtos`; os 3 mais baratos da cidade."""
        melhor: dict[str, tuple[Posto, str, float]] = {}
        for produto in produtos:
            for posto in await backend.postos(produto=produto, cidade=cidade, limite=10):
                preco = posto.preco(produto)
                if preco is None:
                    continue
                atual = melhor.get(posto.id)
                if atual is None or preco.preco < atual[2]:
                    melhor[posto.id] = (posto, produto, preco.preco)
        ordem = sorted(melhor.values(), key=lambda x: x[2])
        return [(posto, produto) for posto, produto, _ in ordem[:3]]

    @tool("postos_recomendados", args_schema=ArgPostos)
    async def postos_recomendados(
        config: RunnableConfig,
        placa: str | None = None,
        cidade: str | None = None,
        combustivel: str | None = None,
    ) -> str:
        """Os 3 postos mais baratos da rede do Prime para o combustível do veículo, na cidade
        da filial (ou na informada), com link de rota do Google Maps. Use para "onde abastecer",
        "posto mais barato", "posto perto". Mande os links como vieram."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        comb = (v.combustivel or combustivel or "").strip().lower()
        if comb not in (*PRODUTOS_DO_COMBUSTIVEL, "flex"):
            return (
                f"Não sei o combustível do veículo {v.placa}. Pergunte se é gasolina, etanol "
                "ou diesel."
            )
        local = await cidade_de(v, ctx, cidade)
        if local is None:
            return "Não sei a cidade. Pergunte em qual cidade a pessoa está."

        linhas: list[str] = []
        if comb == "flex":
            etanol = await mais_baratos(("etanol",), local)
            gasolina = await mais_baratos(("gasolina",), local)
            if etanol and gasolina:
                pe = etanol[0][0].preco("etanol").preco  # type: ignore[union-attr]
                pg = gasolina[0][0].preco("gasolina").preco  # type: ignore[union-attr]
                razao = pe / pg
                if razao <= LIMITE_ETANOL:
                    escolha, rotulo = etanol, "etanol"
                    motivo = "compensa (até 70 %)"
                else:
                    escolha, rotulo = gasolina, "gasolina"
                    motivo = "não compensa (acima de 70 %)"
                linhas.append(
                    f"Veículo flex: recomendo *{rotulo}*. O etanol mais barato ({reais(pe)}) "
                    f"custa {razao * 100:.0f} % da gasolina ({reais(pg)}), {motivo}."
                )
                escolhidos, nome_produto = escolha, rotulo
            else:
                escolhidos = etanol or gasolina
                nome_produto = "etanol ou gasolina"
        else:
            escolhidos = await mais_baratos(PRODUTOS_DO_COMBUSTIVEL[comb], local)
            nome_produto = comb
        if not escolhidos:
            return f"Não encontrei preço de {nome_produto} em {local} na rede do Prime."

        linhas.append(f"Postos mais baratos em {local}:")
        linhas.extend(linha_posto(i, p, prod) for i, (p, prod) in enumerate(escolhidos, 1))
        linhas.append("Preço informado pelo posto ao Prime; pode ter mudado.")
        linhas.append(await resumo_cotas(v, ctx))
        return "\n".join(linhas)

    async def resumo_cotas(v: Veiculo, ctx: Contexto) -> str:
        prime = v.prime
        if prime is None or prime.saldo_contratado is None:
            veiculo = "veículo sem dado do Prime"
        elif prime.saldo_contratado == 0:
            veiculo = "veículo sem limite no Prime"
        elif prime.saldo_restante is None:
            veiculo = "veículo sem dado do Prime"
        else:
            veiculo = f"veículo {reais(max(0.0, prime.saldo_restante))} restantes"
        texto = f"Cota: {veiculo}"
        if v.condutor_id == ctx.pessoa.id:
            cota = await cota_propria(ctx)
            if cota and cota.cota_litros_mes is not None:
                texto += f"; você {litros_br(cota.restante_litros or 0)} L restantes no mês"
            else:
                texto += "; você sem cota pessoal"
        return texto + "."

    @tool("regras_abastecimento", args_schema=ArgPlaca)
    async def regras_abastecimento(config: RunnableConfig, placa: str | None = None) -> str:
        """Regras de abastecimento vigentes do veículo: horário permitido, intervalo mínimo,
        máximo por dia, faixa de km/L e capacidade do tanque. Use para "quais as regras",
        "que horas posso abastecer"."""
        ctx = contexto_de(config)
        v = await veiculo_alvo(ctx, placa)
        if isinstance(v, str):
            return v
        regra = await backend.regra_abastecimento_vigente(v.id)
        if regra is not None:
            inicio, fim = regra.hora_inicio[:5], regra.hora_fim[:5]
            intervalo, max_dia = regra.intervalo_minimo_min, regra.max_por_dia
            faixas = {k: (f.min, f.max) for k, f in regra.faixas_km_l.items()}
            fonte = "cadastro da frota"
        else:
            inicio = parametros.inicio.strftime("%H:%M")
            fim = parametros.fim.strftime("%H:%M")
            intervalo, max_dia = parametros.intervalo_min, parametros.max_por_dia
            faixas = dict(parametros.faixas_km_l)
            fonte = "padrão da empresa"
        linhas = [
            f"Regras de abastecimento do {v.placa} ({fonte}):",
            f"Horário permitido: das {inicio} às {fim}",
            f"Intervalo mínimo entre abastecimentos: {_intervalo(intervalo)}",
            f"Máximo por dia: {max_dia}",
        ]
        combs = ("gasolina", "etanol") if v.combustivel == "flex" else (v.combustivel or "",)
        for c in combs:
            if c in faixas:
                mn, mx = faixas[c]
                linhas.append(f"Média aceita ({c}): {litros_br(mn)} a {litros_br(mx)} km/L")
        tanque = parametros.tanque(v.modelo, v.capacidade_tanque_l)
        if tanque:
            linhas.append(f"Capacidade do tanque: {litros_br(tanque)} L")
        linhas.extend([KM_EXATO, PENDURADO])
        return "\n".join(linhas)

    return [minha_cota, postos_recomendados, regras_abastecimento]
