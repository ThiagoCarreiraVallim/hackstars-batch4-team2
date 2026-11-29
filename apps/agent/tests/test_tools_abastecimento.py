"""Tools de abastecimento (#41): cota, postos recomendados e regras vigentes. Dados SIMULADOS."""

from datetime import UTC, datetime
from urllib.parse import unquote

import pytest
from apoio_agente import ANA, JOAO, LUCAS, MARIA, contexto

from agent.backend.mock import MockBackend
from agent.backend.modelos import CotaPessoa, Posto, PrimeVeiculo, RegraAbastecimento
from agent.core.tools import criar_tools
from agent.core.tools_abastecimento import (
    link_rota,
    litros_br,
    texto_cota_pessoa,
    texto_cota_veiculo,
)

THIAGO = "5566999990004"  # condutor do Polo RQP3E45 (flex, Sinop), sem cota pessoal
CARLOS = "5566999990003"  # condutor da S10 QBF3D45 (diesel), cota 120 L


@pytest.fixture
def backend():
    return MockBackend()


@pytest.fixture
def tools(backend):
    return {t.name: t for t in criar_tools(backend)}


async def rodar(tools, nome, ctx, **args):
    return await tools[nome].ainvoke(args, config={"configurable": {"contexto": ctx}})


def cota(situacao, cota=120.0, consumido=85.4, restante=34.6):
    return CotaPessoa(
        pessoa_id="p",
        mes="2026-11",
        cota_litros_mes=cota,
        consumido_litros=consumido,
        restante_litros=restante,
        percentual_usado=71.2,
        situacao=situacao,
        abastecimentos=4,
    )


def test_textos_de_cota():
    assert litros_br(85.4) == "85,4" and litros_br(120) == "120" and litros_br(0) == "0"
    assert (
        texto_cota_pessoa(cota("ok"))
        == "Sua cota de novembro: 120 L. Já usou 85,4 L e restam *34,6 L*."
    )
    assert "mais de 80 %" in texto_cota_pessoa(cota("atencao", restante=10))
    assert "acabou" in texto_cota_pessoa(cota("esgotada", consumido=130, restante=0))
    assert texto_cota_pessoa(None) == "Você não tem cota pessoal de litros cadastrada."
    assert "não tem cota" in texto_cota_pessoa(cota("sem_cota", cota=None, restante=None))


async def test_texto_cota_veiculo(backend):
    v = await backend.veiculo_por_placa("RQX1A23")
    assert texto_cota_veiculo(v) == (
        "Cota do veículo *RQX1A23* no Prime: R$ 1.200,00 contratados, *R$ 430,00* restantes "
        "no ciclo (atualizado em 27/11 às 08:10)."
    )
    sem_hora = v.model_copy(update={"prime": PrimeVeiculo(saldo_contratado=100, saldo_restante=5)})
    assert texto_cota_veiculo(sem_hora).endswith("restantes no ciclo.")
    so_contratado = v.model_copy(update={"prime": PrimeVeiculo(saldo_contratado=100)})
    assert texto_cota_veiculo(so_contratado) == "O Prime não informou o saldo deste veículo."


async def test_minha_cota_traz_as_duas(tools, backend):
    r = await rodar(tools, "minha_cota", await contexto(backend, JOAO))
    assert "Cota do veículo *RQX1A23* no Prime" in r and "*R$ 430,00* restantes" in r
    # Hilux em novembro: 62,4 + 58 + 60,5 + 41,2 = 222,1 L de 300 L
    assert "Sua cota de novembro: 300 L. Já usou 222,1 L e restam *77,9 L*." in r

    r = await rodar(tools, "minha_cota", await contexto(backend, MARIA))
    assert "O veículo *SBR2C34* não tem limite de saldo no Prime." in r
    assert "Atenção: você já usou mais de 80 % da cota." in r

    r = await rodar(tools, "minha_cota", await contexto(backend, THIAGO))
    assert "O Prime não informou o saldo deste veículo." in r
    assert "Você não tem cota pessoal de litros cadastrada." in r


async def test_cota_esgotada(tools, backend):
    backend.cotas_["p-joao"] = 200
    r = await rodar(tools, "minha_cota", await contexto(backend, JOAO))
    assert "restam *0 L*" in r and "Sua cota do mês acabou" in r


async def test_gestor_ve_so_a_cota_do_veiculo_de_outra_placa(tools, backend):
    chamadas: list[str] = []
    original = backend.cota_pessoa

    async def espiar(pessoa_id, mes):
        chamadas.append(pessoa_id)
        return await original(pessoa_id, mes)

    backend.cota_pessoa = espiar
    r = await rodar(tools, "minha_cota", await contexto(backend, ANA), placa="QBF3D45")
    assert "Cota do veículo *QBF3D45*" in r and "*R$ 120,00* restantes" in r
    assert "Sua cota" not in r and "120 L" not in r
    assert chamadas == []
    # sem placa: a gestora não tem veículo, mas vê a própria cota pessoal (nunca a de outro)
    r = await rodar(tools, "minha_cota", await contexto(backend, ANA))
    assert "Informe a placa" in r and chamadas == ["p-ana"]
    # condutor não vê veículo de outro
    r = await rodar(tools, "minha_cota", await contexto(backend, JOAO), placa="SBR2C34")
    assert r.startswith("Não encontrei a placa SBR2C34")


async def test_postos_diesel_tres_mais_baratos(tools, backend):
    r = await rodar(tools, "postos_recomendados", await contexto(backend, JOAO))
    linhas = r.splitlines()
    assert linhas[0] == "Postos mais baratos em Sinop:"
    assert linhas[1] == (
        "1) Posto Simulado 2 · Rua Exemplo, 200, Jardim Fictício · Diesel *R$ 5,89* "
        "(preço de 27/11) · rota: https://www.google.com/maps/dir/?api=1&destination=-11.851,-55.498"
    )
    assert linhas[2].startswith("2) Posto Simulado 3 ·") and "Diesel S10 *R$ 5,99*" in linhas[2]
    assert linhas[3].startswith("3) Posto Simulado 1 ·") and "*R$ 6,09*" in linhas[3]
    assert "Posto Simulado 4" not in r
    assert "Preço informado pelo posto ao Prime; pode ter mudado." in r
    assert linhas[-1] == "Cota: veículo R$ 430,00 restantes; você 77,9 L restantes no mês."


async def test_postos_flex_escolhe_etanol_ate_70_por_cento(tools, backend):
    # Sinop: etanol 4,19 / gasolina 6,19 = 68 %
    r = await rodar(tools, "postos_recomendados", await contexto(backend, THIAGO))
    assert "recomendo *etanol*" in r and "68 %" in r
    assert "1) Posto Simulado 1 ·" in r and "Etanol *R$ 4,19*" in r
    assert "você sem cota pessoal" in r
    # Sorriso: etanol 4,59 / gasolina 6,09 = 75 %
    r = await rodar(tools, "postos_recomendados", await contexto(backend, MARIA))
    assert "recomendo *gasolina*" in r and "75 %" in r
    assert "1) Posto Simulado 5 ·" in r and "Gasolina *R$ 6,09*" in r
    assert "veículo sem limite no Prime" in r


async def test_postos_cidade_nao_informada_usa_ultimo_abastecimento(tools, backend):
    backend.filiais_ = [
        f.model_copy(update={"cidade": "Não informada"}) if f.id == "f-sinop" else f
        for f in backend.filiais_
    ]
    r = await rodar(tools, "postos_recomendados", await contexto(backend, JOAO))
    assert r.startswith("Postos mais baratos em Sinop:")
    # sem filial útil nem abastecimento recente
    backend.abastecimentos_ = []
    r = await rodar(tools, "postos_recomendados", await contexto(backend, JOAO))
    assert r == "Não sei a cidade. Pergunte em qual cidade a pessoa está."
    r = await rodar(tools, "postos_recomendados", await contexto(backend, JOAO), cidade="Sorriso")
    assert "Postos mais baratos em Sorriso:" in r and "Posto Simulado 6" in r


async def test_postos_sem_preco_e_sem_combustivel(tools, backend):
    ctx = await contexto(backend, JOAO)
    r = await rodar(tools, "postos_recomendados", ctx, cidade="Cidade Fictícia")
    assert r == "Não encontrei preço de diesel em Cidade Fictícia na rede do Prime."
    for v in backend.veiculos:
        if v.placa == "RQX1A23":
            v.combustivel = None
    r = await rodar(tools, "postos_recomendados", ctx)
    assert "Pergunte se é gasolina, etanol ou diesel" in r
    r = await rodar(tools, "postos_recomendados", ctx, combustivel="gasolina")
    assert "Gasolina *R$ 6,19*" in r
    r = await rodar(tools, "postos_recomendados", ctx, placa="xx")
    assert "inválida" in r


async def test_flex_com_um_produto_so(tools, backend):
    backend.postos_ = [
        p.model_copy(update={"precos": [x for x in p.precos if x.produto == "gasolina"]})
        for p in backend.postos_
    ]
    r = await rodar(tools, "postos_recomendados", await contexto(backend, THIAGO))
    assert "recomendo" not in r and "Gasolina *R$ 6,19*" in r
    backend.postos_ = []
    r = await rodar(tools, "postos_recomendados", await contexto(backend, THIAGO))
    assert r == "Não encontrei preço de etanol ou gasolina em Sinop na rede do Prime."


def test_link_rota_sem_coordenadas():
    p = Posto(id="x", nome="Posto Simulado 4", endereco="Rua Teste, 40", cidade="Sinop", uf="MT")
    link = link_rota(p)
    assert link.startswith("https://www.google.com/maps/dir/?api=1&destination=")
    assert " " not in link
    assert unquote(link.split("destination=")[1]) == "Rua Teste, 40, Sinop, MT"


async def test_regras_padrao_quando_nao_ha_regra(tools, backend):
    r = await rodar(tools, "regras_abastecimento", await contexto(backend, JOAO))
    assert "Regras de abastecimento do RQX1A23 (padrão da empresa):" in r
    assert "Horário permitido: das 05:00 às 21:00" in r
    assert "Intervalo mínimo entre abastecimentos: 2 h" in r
    assert "Máximo por dia: 3" in r
    assert "Média aceita (diesel): 5 a 13 km/L" in r
    assert "Capacidade do tanque: 80 L" in r
    assert "Informe o km exato do painel, sem arredondar." in r
    assert "Deixar abastecimento pendurado no posto é proibido pela empresa." in r


async def test_regras_vigentes_da_api(tools, backend):
    backend.regras_["v-polo"] = RegraAbastecimento(
        hora_inicio="06:00",
        hora_fim="20:30",
        intervalo_minimo_min=90,
        max_por_dia=2,
        faixas_km_l={"gasolina": {"min": 8, "max": 12.5}, "etanol": {"min": 6, "max": 9}},
    )
    r = await rodar(tools, "regras_abastecimento", await contexto(backend, THIAGO))
    assert "(cadastro da frota)" in r and "das 06:00 às 20:30" in r
    assert "1 h 30 min" in r and "Máximo por dia: 2" in r
    assert "Média aceita (gasolina): 8 a 12,5 km/L" in r and "(etanol): 6 a 9" in r
    assert "Capacidade do tanque: 52 L" in r
    backend.regras_["v-polo"] = backend.regras_["v-polo"].model_copy(
        update={"intervalo_minimo_min": 45}
    )
    r = await rodar(tools, "regras_abastecimento", await contexto(backend, THIAGO))
    assert "45 min" in r
    r = await rodar(tools, "regras_abastecimento", await contexto(backend, LUCAS))
    assert "Informe a placa" in r


async def test_mock_cota_e_postos(backend):
    c = await backend.cota_pessoa("p-joao", "2026-11")
    assert c.consumido_litros == 222.1 and c.situacao == "ok" and c.abastecimentos == 4
    assert (await backend.cota_pessoa("p-joao", "2026-10")).consumido_litros == 0
    assert await backend.cota_pessoa("nao-existe", "2026-11") is None
    postos = await backend.postos(produto="etanol", cidade="sinop", limite=2)
    assert [p.nome for p in postos] == ["Posto Simulado 1", "Posto Simulado 3"]
    assert await backend.regra_abastecimento_vigente("v-hilux") is None
    assert all(p.preco("gasolina").atualizado_em < datetime.now(UTC) for p in backend.postos_)
