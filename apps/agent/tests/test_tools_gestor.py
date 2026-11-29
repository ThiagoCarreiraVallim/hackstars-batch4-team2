"""Modo gestor no WhatsApp (#40): resumo, bloqueados, chamados atrasados e aprovação de
checklist sobre o C2 (checklist semanal) e o C3 (gastos), com escopo aplicado na tool."""

import json
from datetime import datetime, timedelta

import httpx
import pytest
import respx
from apoio_agente import ANA, HOJE, JOAO, LUCAS, backend_mock, chamar, contexto, mensagem, modelo
from langchain_core.messages import ToolMessage

from agent.backend.http import HttpBackend
from agent.backend.modelos import Chamado, Pessoa
from agent.core import Agente
from agent.core.contexto import FUSO_MT, Contexto, Sessao
from agent.core.prompt import prompt_sistema
from agent.core.tools import criar_tools
from agent.core.tools_gestor import (
    NEGADO,
    SO_QUEM_APROVA,
    atrasado_desde,
    lista_curta,
    tempo_atraso,
)

DIRETORA = "5566999990077"
SEM_CHAMADOS = "Chamados ficam com o gestor de departamento e o gestor de frota."
SEM_APROVACAO = "A placa {} não tem checklist esperando aprovação entre os veículos que você"


@pytest.fixture
def backend():
    b = backend_mock()
    b.pessoas.append(
        Pessoa(
            id="p-diretora",
            nome="Helena Prado",
            telefone=DIRETORA,
            papel="diretoria",
            filial_id="f-sinop",
            simulado=True,
        )
    )
    return b


@pytest.fixture
def tools(backend):
    return {t.name: t for t in criar_tools(backend)}


async def rodar(tools, nome, ctx, **args):
    return await tools[nome].ainvoke(args, config={"configurable": {"contexto": ctx}})


def mt(dia: int, h: int, m: int = 0) -> datetime:
    return datetime(2026, 11, dia, h, m, tzinfo=FUSO_MT)


async def test_resumo_da_gestora_so_da_filial_e_dos_departamentos(tools, backend):
    r = await rodar(tools, "resumo_gestao", await contexto(backend, ANA))
    assert "Escopo: Amazônia Máquinas Sinop (seus departamentos)" in r
    assert "entregues 2 de 4 (prazo: sexta, 27/11 às 17:00)" in r
    assert "Bloqueados: 1 (RQA8J90)" in r
    assert "Em aprovação: 1 (QBA7H89, libera às 12:05)" in r
    assert "Vencem em menos de 24 h: 0\n" in r
    assert "Chamados atrasados: 1" in r  # ch-1 da Hilux: aberto 20/11 + 72 h
    # locação simulada: Hilux, Polo e Amarok (Localiza) · manutenção 4 × 420
    assert "manutenção R$ 1.680,00 · locação R$ 9.450,00" in r
    # a S10 é do d-comercial e a Strada/Uno são de Sorriso: ficam fora
    assert "QBF3D45" not in r and "SBR2C34" not in r and "SBU5F67" not in r


async def test_resumo_da_gestora_sem_departamento_ve_a_filial_toda(tools, backend):
    ctx = await contexto(backend, ANA)
    ctx.pessoa = ctx.pessoa.model_copy(update={"departamento_ids": None})
    r = await rodar(tools, "resumo_gestao", ctx)
    assert "Escopo: Amazônia Máquinas Sinop\n" in r and "entregues 2 de 5" in r
    assert "Bloqueados: 2 (QBF3D45, RQA8J90)" in r and "manutenção R$ 2.100,00" in r
    assert "SBR2C34" not in r


async def test_gestao_frota_e_diretoria_veem_todas_as_filiais(tools, backend):
    r = await rodar(tools, "resumo_gestao", await contexto(backend, LUCAS))
    assert "Escopo: todas as filiais" in r and "entregues 2 de 9" in r and "SBR2C34" in r
    diretora = await contexto(backend, DIRETORA)
    resumo = await rodar(tools, "resumo_gestao", diretora)
    assert "entregues 2 de 9" in resumo
    # #127: a diretoria não vê chamados
    assert "Chamados atrasados" not in resumo
    assert await rodar(tools, "chamados_atrasados", diretora) == SEM_CHAMADOS
    assert "SBR2C34" in await rodar(tools, "checklists_bloqueados", diretora)
    assert await rodar(tools, "aprovar_checklists", diretora) == SO_QUEM_APROVA
    assert diretora.sessao.pendente is None


async def test_condutor_recebe_acesso_negado(tools, backend):
    ctx = await contexto(backend, JOAO)
    for nome in ("resumo_gestao", "checklists_bloqueados", "chamados_atrasados"):
        assert await rodar(tools, nome, ctx) == NEGADO
    assert await rodar(tools, "aprovar_checklists", ctx, placas=["QBA7H89"]) == NEGADO


async def test_checklists_bloqueados_com_primeiro_nome(tools, backend):
    r = await rodar(tools, "checklists_bloqueados", await contexto(backend, ANA))
    assert r.splitlines() == [
        "- RQA8J90 · Amarok · Operações · sem usuário · não entregue até sexta, 27/11 às 17:00",
        "- QBA7H89 · Saveiro · Operações · sem usuário · não entregue até sexta, 27/11 às 17:00"
        " (em aprovação, libera às 12:05)",
    ]
    r = await rodar(tools, "checklists_bloqueados", await contexto(backend, LUCAS))
    assert "- QBF3D45 · S10 · Comercial · Carlos · não entregue até sexta, 27/11" in r
    assert "Eduardo" not in r and "Lima" not in r  # LGPD: só o primeiro nome

    async def nenhum(**_):
        return []

    backend.checklists_semana = nenhum
    assert await rodar(tools, "checklists_bloqueados", await contexto(backend, LUCAS)) == (
        "Nenhum veículo bloqueado por checklist."
    )


def chamado(id_: str, veiculo: str, status: str = "aberto", **extra) -> Chamado:
    base = {
        "aberto_por": "p-ana",
        "canal": "web",
        "categoria": "mecanica",
        "prioridade": "media",
        "descricao": "simulado",
        "aberto_em": mt(20, 9),
    }
    return Chamado(id=id_, veiculo_id=veiculo, status=status, **{**base, **extra})


async def test_chamados_atrasados_usam_prazo_em_ou_sla(tools, backend):
    backend.chamados_ += [
        chamado("aaaa1111-x", "v-polo", prazo_em=mt(28, 8)),  # 4 h
        chamado("bbbb2222-x", "v-amarok", "novo", sla_horas=24, aberto_em=mt(19, 9)),
        # prazo_em tem prioridade sobre o SLA: ainda no prazo
        chamado("cccc3333-x", "v-hilux", "em_tratamento", sla_horas=1, prazo_em=mt(30, 9)),
        chamado("dddd4444-x", "v-hilux", "resolvido", sla_horas=1),
        chamado("eeee5555-x", "v-hilux", "cancelado", prazo_em=mt(21, 9)),
        chamado("ffff6666-x", "v-strada", sla_horas=1),  # Sorriso: fora do escopo da Ana
    ]
    r = await rodar(tools, "chamados_atrasados", await contexto(backend, ANA))
    linhas = r.splitlines()
    assert linhas == [
        "- BBBB2222 · RQA8J90 · mecanica · aberto em 19/11/2026 · atrasado há 8 dias"
        " · sem responsável",
        "- CH-1 · RQX1A23 · mecanica · aberto em 20/11/2026 · atrasado há 5 dias"
        " · Oficina Sinop Diesel",
        "- AAAA1111 · RQP3E45 · mecanica · aberto em 20/11/2026 · atrasado há 4 horas"
        " · sem responsável",
    ]
    lucas = await contexto(backend, LUCAS)
    r = await rodar(tools, "chamados_atrasados", lucas)
    assert "FFFF6666 · SBR2C34" in r and "CH-2" not in r  # ch-2: prazo_em 01/12


def test_regras_de_atraso_e_listas():
    agora = mt(28, 12)
    assert atrasado_desde(chamado("x", "v", prazo_em=mt(28, 11)), agora) == mt(28, 11)
    assert atrasado_desde(chamado("x", "v"), agora) is None  # sem prazo nem SLA
    sem_fuso = chamado("x", "v", prazo_em=datetime(2026, 11, 28, 10))  # UTC
    assert atrasado_desde(sem_fuso, agora) is not None
    assert tempo_atraso(timedelta(days=1, hours=3)) == "1 dia"
    assert tempo_atraso(timedelta(minutes=10)) == "1 hora"
    placas = [f"AAA{i:04d}" for i in range(12)]
    assert lista_curta(placas).endswith("AAA0009 e mais 2")
    assert lista_curta(placas[:2]) == "AAA0000, AAA0001"


async def test_gasto_indisponivel_nao_quebra_o_resumo(tools, backend):
    async def sem_rota(**_):
        return None

    async def fora(**_):
        raise httpx.ConnectError("C3 fora")

    for falha in (sem_rota, fora):
        backend.gastos_mes = falha
        r = await rodar(tools, "resumo_gestao", await contexto(backend, ANA))
        assert r.endswith("Gasto do mês: indisponível no momento.")
        assert "entregues 2 de 4" in r


async def test_aprovar_previa_sim_e_nao_repete(tools, backend):
    sessao = Sessao()
    ctx1 = await contexto(backend, ANA, "g1", sessao)
    # fora da filial, fora do departamento e bloqueado (não em aprovação): mesma resposta
    for placa in ("SBR2C34", "QBF3D45", "RQA8J90"):
        r = await rodar(tools, "aprovar_checklists", ctx1, placas=[placa])
        assert r.startswith(SEM_APROVACAO.format(placa))
    r = await rodar(tools, "aprovar_checklists", ctx1, placas=["qba-7h89"])
    assert "Confirma a aprovação do checklist de *QBA7H89*? O veículo é liberado na hora." in r
    assert sessao.pendente.tipo == "aprovacao_checklist"
    assert sessao.pendente.dados == {"itens": [{"checklist_id": "c-saveiro", "placa": "QBA7H89"}]}
    assert "ainda não confirmou" in await rodar(tools, "confirmar_registro", ctx1)

    ctx2 = await contexto(backend, ANA, "g2", sessao)
    r = await rodar(tools, "confirmar_registro", ctx2)
    assert r == "GRAVADO: aprovado QBA7H89. O veículo foi liberado."
    saveiro = await backend.veiculo_por_placa("QBA7H89")
    assert saveiro.cartao.status == "liberado"
    assert "Não há registro pendente" in await rodar(tools, "confirmar_registro", ctx2)
    ctx3 = await contexto(backend, ANA, "g3", sessao)
    assert await rodar(tools, "aprovar_checklists", ctx3) == "Não há checklist esperando aprovação."


async def test_aprovar_quando_outro_gestor_ja_aprovou(tools, backend):
    sessao = Sessao()
    lucas = await contexto(backend, LUCAS, "g1", sessao)
    assert "*QBA7H89*" in await rodar(tools, "aprovar_checklists", lucas)
    outra = Sessao()
    await rodar(tools, "aprovar_checklists", await contexto(backend, ANA, "a1", outra))
    await rodar(tools, "confirmar_registro", await contexto(backend, ANA, "a2", outra))
    r = await rodar(tools, "confirmar_registro", await contexto(backend, LUCAS, "g2", sessao))
    assert r == "GRAVADO: QBA7H89 já tinha sido aprovado."


SEMANA_API = [
    {
        "veiculo_id": "v1",
        "placa": "ABC1D23",
        "modelo": "Hilux",
        "departamento": None,
        "usuarios": [],
        "status": "em_aprovacao",
        "prazo": "2026-11-27T21:00:00.000Z",
        "ultimo_checklist_em": "2026-11-28T15:55:00.000Z",
        "aprovacao_ate": "2026-11-28T16:05:00.000Z",
        "checklist_id": "ck-1",
        "fotos_refazer": [],
    },
    {
        "veiculo_id": "v2",
        "placa": "XYZ4E56",
        "modelo": "Strada",
        "departamento": None,
        "usuarios": [],
        "status": "em_aprovacao",
        "prazo": "2026-11-27T21:00:00.000Z",
        "ultimo_checklist_em": "2026-11-28T15:56:00.000Z",
        "aprovacao_ate": "2026-11-28T16:06:00.000Z",
        "checklist_id": "ck-2",
        "fotos_refazer": [],
    },
]


@respx.mock
async def test_aprovar_pela_api_com_pessoa_origem_e_idempotency_key():
    base = "http://api.test"
    respx.get(f"{base}/checklists/semana", params={"filial_id": "f1"}).respond(json=SEMANA_API)
    um = respx.post(f"{base}/checklists/ck-1/aprovar").respond(
        json={
            "id": "ck-1",
            "veiculo_id": "v1",
            "placa": "ABC1D23",
            "prazo_situacao": "aprovado_gestor",
            "aprovado_em": "2026-11-28T16:01:00.000Z",
            "aprovado_por": "p-ana",
            "liberacao": None,
        }
    )
    dois = respx.post(f"{base}/checklists/ck-2/aprovar").respond(409)
    backend = HttpBackend(base, token="tk")
    tools = {t.name: t for t in criar_tools(backend)}
    ana = Pessoa(id="p-ana", nome="Ana Rocha", telefone=ANA, papel="gestor_filial", filial_id="f1")
    sessao = Sessao()
    ctx1 = Contexto(pessoa=ana, filial=None, id_mensagem="wamid.1", hoje=HOJE, sessao=sessao)
    r = await rodar(tools, "aprovar_checklists", ctx1)
    assert "Confirma a aprovação do checklist de *ABC1D23* e *XYZ4E56*?" in r
    ctx2 = Contexto(pessoa=ana, filial=None, id_mensagem="wamid.2", hoje=HOJE, sessao=sessao)
    r = await rodar(tools, "confirmar_registro", ctx2)
    assert r == (
        "GRAVADO: aprovado ABC1D23. O veículo foi liberado. XYZ4E56 já tinha sido aprovado."
    )
    pedido = um.calls.last.request
    assert json.loads(pedido.content) == {
        "pessoa_id": "p-ana",
        "origem": "whatsapp",
        "id_mensagem": "wamid.2:0",
    }
    assert pedido.headers["Idempotency-Key"] == "wamid.2:0"
    assert dois.calls.last.request.headers["Idempotency-Key"] == "wamid.2:1"
    # a mesma confirmação de novo não aprova outra vez
    assert "Não há registro pendente" in await rodar(tools, "confirmar_registro", ctx2)
    assert um.call_count == 1
    await backend.aclose()


@respx.mock
async def test_meu_veiculo_mostra_status_do_c2_pela_api():
    base = "http://api.test"
    respx.get(f"{base}/veiculos", params={"condutor_id": "p1"}).respond(
        json=[
            {
                "id": "v2",
                "placa": "XYZ4E56",
                "marca": "Fiat",
                "modelo": "Strada",
                "filial_id": "f1",
                "condutor_id": "p1",
                "situacao": "ativo",
                "km_atual": 100,
            }
        ]
    )
    linha = {**SEMANA_API[1], "status": "bloqueado", "fotos_refazer": ["painel"]}
    respx.get(f"{base}/checklists/semana", params={"veiculo_id": "v2"}).respond(json=[linha])
    tools = {t.name: t for t in criar_tools(HttpBackend(base))}
    joao = Pessoa(id="p1", nome="João", telefone=JOAO, papel="condutor", filial_id="f1")
    ctx = Contexto(pessoa=joao, filial=None, id_mensagem="m1", hoje=HOJE)
    r = await rodar(tools, "meu_veiculo", ctx)
    assert "Checklist semanal: BLOQUEADO: não entregue até sexta, 27/11 às 17:00." in r
    assert "Foto(s) a refazer: painel." in r


async def test_grafo_resumo_e_aprovacao_pelo_whatsapp(backend):
    m = modelo(
        chamar("resumo_gestao"),
        "Resumo da semana: *2* de *5* entregues.",
        chamar("aprovar_checklists", id_="call-2"),
        "Confirma a aprovação do checklist de *QBA7H89*?",
        chamar("confirmar_registro", id_="call-3"),
        "Aprovado. O veículo foi liberado.",
    )
    ag = Agente(backend=backend, modelo=m, hoje=lambda: HOJE)
    assert "entregues" in await ag.responder(mensagem(ANA, "resumo", "w1"))
    tool_msg = next(x for x in m.recebidas[1] if isinstance(x, ToolMessage))
    assert "entregues 2 de 4" in tool_msg.content and "Em aprovação: 1" in tool_msg.content
    await ag.responder(mensagem(ANA, "aprovar", "w2"))
    assert await ag.responder(mensagem(ANA, "sim", "w3")) == "Aprovado. O veículo foi liberado."
    assert next(c for c in backend.checklists if c.id == "c-saveiro").prazo_situacao == (
        "aprovado_gestor"
    )


async def test_prompt_do_modo_gestor(backend):
    ctx = await contexto(backend, DIRETORA)
    texto = prompt_sistema(ctx)
    assert "diretoria (vê o resumo de gestão de todas as filiais)" in texto
    assert "7. Gestão" in texto and "aprovar_checklists" in texto
