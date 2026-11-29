import base64
import hashlib

import pytest
from apoio_agente import ANA, JOAO, LUCAS, MARIA, backend_mock, contexto

from agent.backend.modelos import Foto
from agent.core.contexto import Sessao
from agent.core.formato import (
    km_br,
    mascarar_cnh,
    mascarar_cpf,
    para_whatsapp,
    reais,
)
from agent.core.tools import criar_tools


@pytest.fixture
def backend():
    return backend_mock()


@pytest.fixture
def tools(backend):
    return {t.name: t for t in criar_tools(backend)}


async def rodar(tools, nome, ctx, **args):
    return await tools[nome].ainvoke(args, config={"configurable": {"contexto": ctx}})


def test_formato():
    assert mascarar_cpf("529.982.247-25") == "***.982.247-**"
    assert mascarar_cpf("123") == "***.***.***-**"
    assert mascarar_cnh("12345678901") == "*******8901"
    assert mascarar_cnh(None) == "*" * 11
    assert km_br(48210) == "48.210 km" and km_br(None) == "-"
    assert reais(1234.5) == "R$ 1.234,50" and reais(None) == "-"
    assert (
        para_whatsapp("## Título\n**negrito** e __itálico__") == "*Título*\n*negrito* e _itálico_"
    )
    assert para_whatsapp("cpf 52998224725") == "cpf ***.982.247-**"


async def test_meu_veiculo_condutor(tools, backend):
    r = await rodar(tools, "meu_veiculo", await contexto(backend, JOAO))
    assert "RQX1A23" in r and "LIBERADO" in r and "entregue nesta semana" in r and "Localiza" in r
    r = await rodar(tools, "meu_veiculo", await contexto(backend, MARIA))
    assert (
        "BLOQUEADO" in r
        and "checklist semanal vencido" in r
        and "não entregue até sexta, 27/11" in r
    )


async def test_condutor_nao_ve_outro_veiculo(tools, backend):
    ctx = await contexto(backend, JOAO)
    r = await rodar(tools, "buscar_veiculo", ctx, placa="SBR2C34")
    assert "Não encontrei" in r and "Strada" not in r
    assert "inválida" in await rodar(tools, "buscar_veiculo", ctx, placa="xx")
    assert "RQX1A23" in await rodar(tools, "buscar_veiculo", ctx, placa="rqx-1a23")
    assert "Acesso negado" in await rodar(tools, "resumo_filial", ctx)


async def test_gestor_filial(tools, backend):
    ctx = await contexto(backend, ANA)
    assert "S10" in await rodar(tools, "buscar_veiculo", ctx, placa="QBF3D45")
    assert "Não encontrei" in await rodar(tools, "buscar_veiculo", ctx, placa="SBR2C34")
    assert "Informe a placa" in await rodar(tools, "meu_veiculo", ctx)
    r = await rodar(tools, "resumo_filial", ctx)
    assert "Sinop" in r and "Veículos: 5" in r and "QBF3D45" in r
    assert "Chamados em aberto: 2" in r
    assert "Acesso negado" in await rodar(tools, "resumo_filial", ctx, cidade="Sorriso")
    assert "Não encontrei filial" in await rodar(tools, "resumo_filial", ctx, cidade="Marte")


async def test_gestao_frota_ve_tudo(tools, backend):
    ctx = await contexto(backend, LUCAS)
    assert "Strada" in await rodar(tools, "buscar_veiculo", ctx, placa="SBR2C34")
    r = await rodar(tools, "resumo_filial", ctx, cidade="sorríso")
    assert "Cartões bloqueados: SBR2C34" in r
    r = await rodar(tools, "minhas_multas", ctx, placa="RQX1A23")
    assert "Excesso de velocidade" in r


async def test_vencimentos_mascara_cnh(tools, backend):
    ctx = await contexto(backend, JOAO)
    r = await rodar(tools, "proximos_vencimentos", ctx)
    assert "Revisão 50.000 km" in r and "*******5678" in r and "04512345678" not in r
    assert "faltam 12 dias" in r
    r = await rodar(tools, "proximos_vencimentos", await contexto(backend, ANA), placa="QBF3D45")
    assert "ATRASADA" in r and "BLOQUEADO: não entregue" in r
    r = await rodar(tools, "proximos_vencimentos", await contexto(backend, LUCAS))
    assert r == "Nenhum vencimento encontrado."
    r = await rodar(tools, "proximos_vencimentos", ctx, placa="SBR2C34")
    assert "Não encontrei" in r


async def test_abastecimentos_consumo(tools, backend):
    ctx = await contexto(backend, JOAO)
    r = await rodar(tools, "abastecimentos_recentes", ctx)
    assert "Posto Trevo" in r and "Consumo médio: 10.3 km/L" in r
    r = await rodar(tools, "abastecimentos_recentes", ctx, dias=1)
    assert "Nenhum abastecimento" in r
    assert "Não encontrei" in await rodar(tools, "abastecimentos_recentes", ctx, placa="SBR2C34")


async def test_chamados_e_multas(tools, backend):
    ctx = await contexto(backend, JOAO)
    r = await rodar(tools, "meus_chamados", ctx)
    assert "suspensão" in r and "em_andamento" in r
    assert "Não encontrei" in await rodar(tools, "meus_chamados", ctx, placa="QBF3D45")
    assert "Nenhum chamado" in await rodar(tools, "meus_chamados", await contexto(backend, LUCAS))
    r = await rodar(tools, "minhas_multas", ctx)
    assert "130,16" in r and "recurso até 05/12/2026" in r
    assert "130,16" in await rodar(tools, "minhas_multas", ctx, placa="RQX1A23")
    assert "Não encontrei" in await rodar(tools, "minhas_multas", ctx, placa="QBF3D45")
    assert "Nenhuma multa" in await rodar(tools, "minhas_multas", await contexto(backend, MARIA))


async def test_registrar_km_exige_confirmacao_em_outra_mensagem(tools, backend):
    sessao = Sessao()
    ctx1 = await contexto(backend, JOAO, "m1", sessao)
    assert "menor" in await rodar(tools, "registrar_km", ctx1, km=100)
    assert "acima" in await rodar(tools, "registrar_km", ctx1, km=99_000)
    r = await rodar(tools, "registrar_km", ctx1, km=48_300)
    assert "PRÉVIA" in r and backend.registros_km == []
    # o modelo tentou gravar sem a pessoa responder
    assert "ainda não confirmou" in await rodar(tools, "confirmar_registro", ctx1)
    assert backend.registros_km == []

    ctx2 = await contexto(backend, JOAO, "m2", sessao)
    assert "GRAVADO" in await rodar(tools, "confirmar_registro", ctx2)
    reg = backend.registros_km[0]
    assert (reg.km, reg.origem, reg.id_mensagem, reg.fonte) == (48_300, "whatsapp", "m2", "texto")
    assert sessao.pendente is None
    assert "Não há registro" in await rodar(tools, "confirmar_registro", ctx2)


async def test_chamado_com_foto_e_cancelamento(tools, backend):
    bruto = b"foto-do-dano"
    foto = Foto(base64=base64.b64encode(bruto).decode(), sha256=hashlib.sha256(bruto).hexdigest())
    sessao = Sessao(ultima_foto=foto)
    ctx1 = await contexto(backend, JOAO, "m1", sessao)
    r = await rodar(
        tools,
        "abrir_chamado",
        ctx1,
        categoria="Funilaria",
        descricao="Amassado na porta",
        prioridade="urgente",
    )
    assert "com foto" in r and "prioridade media" in r
    ctx2 = await contexto(backend, JOAO, "m2", sessao)
    assert "Chamado aberto" in await rodar(tools, "confirmar_registro", ctx2)
    novo = backend.chamados_[-1]
    assert novo.tem_foto and novo.canal == "whatsapp" and novo.categoria == "funilaria"

    await rodar(tools, "registrar_abastecimento", ctx2, observacao="Nota do posto")
    assert "descartado" in await rodar(tools, "cancelar_registro", ctx2)
    assert "Não havia" in await rodar(tools, "cancelar_registro", ctx2)
    assert "Não encontrei" in await rodar(
        tools, "abrir_chamado", ctx2, categoria="x", descricao="abc", placa="SBR2C34"
    )


async def test_comprovante(tools, backend):
    sessao = Sessao()
    ctx1 = await contexto(backend, MARIA, "m1", sessao)
    r = await rodar(
        tools,
        "registrar_abastecimento",
        ctx1,
        observacao="Abasteci em Sorriso",
        litros=30,
        valor=180,
        km=31_900,
    )
    assert "30.0 L" in r and "R$ 180,00" in r and "31.900 km" in r
    ctx2 = await contexto(backend, MARIA, "m2", sessao)
    assert "Comprovante" in await rodar(tools, "confirmar_registro", ctx2)
    assert backend.comprovantes[0].id_mensagem == "m2"
    assert "Não encontrei" in await rodar(
        tools, "registrar_abastecimento", ctx2, observacao="abc", placa="RQX1A23"
    )
    assert "Não encontrei" in await rodar(tools, "registrar_km", ctx2, km=1, placa="RQX1A23")


async def test_sem_veiculo(tools, backend):
    backend.veiculos = [v for v in backend.veiculos if v.condutor_id != "p-joao"]
    r = await rodar(tools, "meu_veiculo", await contexto(backend, JOAO))
    assert "Não há veículo vinculado" in r


async def test_abastecimento_recusado_por_litros_acima_do_tanque(tools, backend):
    ctx = await contexto(backend, "5566999990004")  # Polo com transação recusada
    situacao = await rodar(tools, "meu_veiculo", ctx)
    # só a transação foi recusada; o cartão segue liberado (é refazer certo)
    assert "LIBERADO" in situacao and "Capacidade do tanque: 52 L" in situacao
    r = await rodar(tools, "abastecimentos_recentes", ctx)
    assert "60.0 L gasolina" in r and "RECUSADO pelo Prime" in r and "52 L" in r
    assert "CAPACIDADE DE TANQUE EXCEDIDA" in r
    assert "Transações recusadas (fora dos totais): 1" in r
    assert "Total: 79.7 L" in r  # só os aprovados
