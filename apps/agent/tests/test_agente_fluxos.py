"""Fluxos do manual: bloqueio no posto, antes de abastecer, setor de frotas, OS silenciosa,
checklist semanal e peguei/devolvi."""

import base64
import hashlib
from datetime import datetime, timedelta

import pytest
from apoio_agente import HOJE, JOAO, MARIA, backend_mock, chamar, contexto, mensagem, modelo

from agent.backend.mock import MockBackend
from agent.backend.modelos import Abastecimento, Foto, NovoAtendimento, NovoChecklist
from agent.core import Agente
from agent.core.contexto import FUSO_MT, AtendimentoAtivo, Sessao
from agent.core.prompt import prompt_sistema
from agent.core.regras import SetorFrota
from agent.core.tools import criar_tools

THIAGO = "5566999990004"  # Polo RQP3E45 com transação recusada hoje 08:12 (60 L)


def mt(dia: int, h: int, m: int = 0) -> datetime:
    return datetime(2026, 11, dia, h, m, tzinfo=FUSO_MT)


def foto(n: int) -> Foto:
    bruto = f"foto-{n}".encode()
    return Foto(base64=base64.b64encode(bruto).decode(), sha256=hashlib.sha256(bruto).hexdigest())


@pytest.fixture
def backend():
    return backend_mock()


@pytest.fixture
def tools(backend):
    setor = SetorFrota(contato="(66) 0000-0000")
    return {t.name: t for t in criar_tools(backend, setor=setor)}


async def rodar(tools, nome, ctx, **args):
    return await tools[nome].ainvoke(args, config={"configurable": {"contexto": ctx}})


async def ctx_em(backend, numero, quando, id_mensagem="m1", sessao=None):
    ctx = await contexto(backend, numero, id_mensagem, sessao)
    ctx.agora = quando
    return ctx


async def test_diagnostico_do_polo(tools, backend):
    r = await rodar(tools, "diagnosticar_bloqueio", await ctx_em(backend, THIAGO, mt(28, 8, 20)))
    assert "Mensagem na maquininha: CAPACIDADE DE TANQUE EXCEDIDA" in r
    assert "hoje às 08:12" in r and "Posto Trevo (Sinop)" in r
    assert "tanque do Polo leva no máximo 52 L" in r
    assert "refazer com 26 a 36 L" in r  # 330 km rodados, gasolina 9–13 km/l
    assert "MÉDIA/KM VEÍCULO FORA DE RESTRIÇÃO" in r  # também travaria
    assert "pendurado" in r


async def test_diagnostico_sem_recusa(tools, backend):
    r = await rodar(tools, "diagnosticar_bloqueio", await ctx_em(backend, JOAO, mt(28, 9)))
    assert "Nenhuma transação recusada" in r and "maquininha" in r
    r = await rodar(tools, "diagnosticar_bloqueio", await ctx_em(backend, MARIA, mt(28, 9)))
    assert "BLOQUEADO" in r and "checklist semanal" in r and "libera o cartão na hora" in r
    r = await rodar(
        tools, "diagnosticar_bloqueio", await ctx_em(backend, JOAO, mt(28, 9)), placa="xx"
    )
    assert "inválida" in r


async def test_diagnostico_por_texto_e_espera(tools, backend):
    # recusa só com o texto da maquininha (sem código) por intervalo
    backend.abastecimentos_.extend(
        [
            Abastecimento(
                id="h1",
                veiculo_id="v-hilux",
                data=mt(28, 7),
                posto="Posto Trevo",
                litros=20,
                valor=130,
                km=48_400,
                combustivel="diesel",
            ),
            Abastecimento(
                id="h2",
                veiculo_id="v-hilux",
                data=mt(28, 8),
                posto="Posto Trevo",
                litros=10,
                valor=65,
                km=48_450,
                combustivel="diesel",
                status="recusado",
                mensagem_prime="TEMPO DE INTERVALO DO CONDUTOR EXCEDIDO",
            ),
            Abastecimento(
                id="h3",
                veiculo_id="v-hilux",
                data=mt(28, 8, 5),
                posto="Posto Trevo",
                litros=10,
                valor=65,
                km=48_450,
                combustivel="diesel",
                status="recusado",
                motivo_recusa="intervalo",
            ),
        ]
    )
    r = await rodar(tools, "diagnosticar_bloqueio", await ctx_em(backend, JOAO, mt(28, 8, 10)))
    assert "TEMPO DE INTERVALO DO CONDUTOR EXCEDIDO" in r
    assert "Libera sozinho hoje às 09:00" in r and "Tentativas recusadas nesse dia: 2" in r


async def test_checar_antes_de_abastecer(tools, backend):
    ctx = await ctx_em(backend, THIAGO, mt(28, 9))
    r = await rodar(tools, "checar_antes_de_abastecer", ctx)
    assert "Pode abastecer (liberado até as 21:00)" in r and "Máximo pelo tanque: 52 L" in r
    assert "17.910 km" in r and "Abastecimentos hoje: 0 de 3" in r and "Veículo flex" in r
    r = await rodar(tools, "checar_antes_de_abastecer", ctx, km=18_240, combustivel="Gasolina")
    assert "a média passa com 26 a 36 L" in r
    r = await rodar(
        tools, "checar_antes_de_abastecer", ctx, km=18_240, litros=60, combustivel="gasolina"
    )
    assert "NÃO passa agora" in r and "CAPACIDADE DE TANQUE EXCEDIDA" in r
    assert "Se a pessoa confirmar" in r  # média: só o setor resolve
    r = await rodar(tools, "checar_antes_de_abastecer", await ctx_em(backend, THIAGO, mt(28, 22)))
    assert "PERÍODO/DATA/HORA RESTRITOS" in r and "amanhã às 05:00" in r
    r = await rodar(tools, "checar_antes_de_abastecer", await ctx_em(backend, MARIA, mt(28, 9)))
    assert "ATENÇÃO: cartão final 7710 BLOQUEADO" in r
    assert "Não encontrei" in await rodar(tools, "checar_antes_de_abastecer", ctx, placa="RQX1A23")


async def test_os_silenciosa_e_setor_frota(tools, backend):
    os_ = await backend.abrir_atendimento(NovoAtendimento(pessoa_id="p-thiago", id_mensagem="m0"))
    sessao = Sessao(atendimento=AtendimentoAtivo(os_.id, os_.codigo, mt(28, 8).isoformat()))
    ctx = await ctx_em(backend, THIAGO, mt(28, 8, 30), sessao=sessao)
    r = await rodar(
        tools,
        "atualizar_atendimento",
        ctx,
        assunto="Bloqueio no posto",
        categoria="Bloqueio",
        prioridade="urgente",
    )
    assert "Não mencione" in r
    at = backend.atendimentos[0]
    assert at.assunto == "Bloqueio no posto" and at.categoria == "bloqueio"
    assert at.prioridade == "media" and at.situacao == "em_andamento"

    r = await rodar(
        tools,
        "encaminhar_setor_frota",
        ctx,
        motivo="média travada com km certo",
        posto="Posto Trevo",
        cidade="Sinop",
        mensagem_maquininha="MÉDIA/KM",
        urgente=True,
    )
    assert "Encaminhado ao setor de frotas: Placa RQP3E45" in r
    assert "fora do horário" in r and "30/11/2026 às 07:00" in r  # sábado
    assert "(66) 0000-0000" in r
    at = backend.atendimentos[0]
    assert at.situacao == "encaminhado" and at.prioridade == "critica"
    assert "Posto Trevo (Sinop)" in at.resumo

    await rodar(tools, "atualizar_atendimento", ctx, resolvido=True)
    assert backend.atendimentos[0].situacao == "resolvido"

    sem_os = await ctx_em(backend, THIAGO, mt(27, 9))
    assert "Sem OS ativa" in await rodar(tools, "atualizar_atendimento", sem_os)
    r = await rodar(
        tools, "encaminhar_setor_frota", sem_os, motivo="precisa de mais abastecimentos"
    )
    assert "em horário de atendimento" in r and "Falta o posto" in r
    assert "Não encontrei" in await rodar(
        tools, "encaminhar_setor_frota", sem_os, motivo="abc", placa="RQX1A23"
    )


async def test_checklist_fora_do_prazo_fica_em_aprovacao(tools, backend):
    # Strada bloqueada (C2): o checklist entra em aprovação por 10 min, sem liberar na hora
    sessao = Sessao()
    ctx1 = await ctx_em(backend, MARIA, mt(28, 9), "c1", sessao)
    assert "Recebi 0 de 5" in await rodar(tools, "registrar_checklist", ctx1)
    for n in range(5):
        sessao.guardar_foto(foto(n))
    assert "menor" in await rodar(tools, "registrar_checklist", ctx1, km=100)
    r = await rodar(
        tools,
        "registrar_checklist",
        ctx1,
        km=31_900,
        itens_com_problema=["farol esquerdo", " "],
        observacoes="risco na porta",
    )
    assert "PRÉVIA" in r and "farol esquerdo" in r and "5 fotos" in r and "risco na porta" in r
    ctx2 = await ctx_em(backend, MARIA, mt(28, 9, 5), "c2", sessao)
    r = await rodar(tools, "confirmar_registro", ctx2)
    assert "fora do prazo" in r and "automaticamente até 12:10" in r and "abrir chamado" in r
    strada = await backend.veiculo_por_placa("SBR2C34")
    assert strada.cartao.status == "bloqueado" and strada.km_atual == 31_900
    assert backend.checklists[-1].prazo_situacao == "em_aprovacao"
    assert backend.checklists[-1].itens_nok == ["farol esquerdo"] and sessao.fotos == []
    # mesma mensagem de novo (idempotente)
    assert (
        await backend.registrar_checklist(
            NovoChecklist(veiculo_id="v-strada", condutor_id="p-maria", id_mensagem="c2")
        )
    ).id == "ck-c2"


async def test_checklist_no_prazo_libera_na_hora(tools, backend):
    sessao = Sessao()
    for n in range(5):
        sessao.guardar_foto(foto(n))
    ctx1 = await ctx_em(backend, JOAO, mt(28, 9), "c1", sessao)
    assert "PRÉVIA" in await rodar(tools, "registrar_checklist", ctx1)
    ctx2 = await ctx_em(backend, JOAO, mt(28, 9, 1), "c2", sessao)
    r = await rodar(tools, "confirmar_registro", ctx2)
    assert "liberado na hora" in r and backend.checklists[-1].prazo_situacao == "no_prazo"


async def test_checklist_fotos_perdidas_no_reinicio(tools, backend):
    sessao = Sessao()
    for n in range(5):
        sessao.guardar_foto(foto(n))
    ctx1 = await ctx_em(backend, JOAO, mt(28, 9), "c1", sessao)
    assert "tudo ok" in await rodar(tools, "registrar_checklist", ctx1)
    sessao.fotos = []  # reiniciou: fotos só ficam na memória
    ctx2 = await ctx_em(backend, JOAO, mt(28, 9), "c2", sessao)
    assert "se perderam" in await rodar(tools, "confirmar_registro", ctx2)
    assert sessao.pendente is None


async def test_peguei_e_devolvi(tools, backend):
    sessao = Sessao()
    ctx1 = await ctx_em(backend, JOAO, mt(28, 9), "u1", sessao)
    assert "não bate" in await rodar(
        tools, "registrar_utilizacao", ctx1, tipo="saida", km=1, combustivel="C"
    )
    assert "falta itinerário" in await rodar(
        tools, "registrar_utilizacao", ctx1, tipo="saida", km=48_220, combustivel="C"
    )
    r = await rodar(
        tools,
        "registrar_utilizacao",
        ctx1,
        tipo="saida",
        km=48_220,
        combustivel="3/4",
        itinerario="Fazenda Boa Vista",
        finalidade="visita técnica",
        passageiros=1,
    )
    assert "Saída (peguei)" in r and "Fazenda Boa Vista" in r and "1 passageiro(s)" in r
    ctx2 = await ctx_em(backend, JOAO, mt(28, 9, 1), "u2", sessao)
    assert "Saída registrada" in await rodar(tools, "confirmar_registro", ctx2)
    r = await rodar(
        tools, "registrar_utilizacao", ctx2, tipo="retorno", km=48_390, combustivel="1/2"
    )
    assert "Retorno (devolvi)" in r
    ctx3 = await ctx_em(backend, JOAO, mt(28, 17), "u3", sessao)
    assert "Retorno registrado" in await rodar(tools, "confirmar_registro", ctx3)
    assert [u.tipo for u in backend.utilizacoes] == ["saida", "retorno"]
    assert (await backend.veiculo_por_placa("RQX1A23")).km_atual == 48_390
    assert (await backend.registrar_utilizacao(backend.utilizacoes[0])).id == backend.utilizacoes[
        0
    ].id
    assert "Não encontrei" in await rodar(
        tools, "registrar_utilizacao", ctx3, tipo="retorno", km=1, combustivel="R", placa="SBR2C34"
    )


# ---------- OS aberta em silêncio pelo Agente ----------


def novo_agente(*respostas, backend=None, relogio=None):
    m = modelo(*respostas)
    relogio = relogio or [mt(28, 8, 20)]
    ag = Agente(
        backend=backend or MockBackend(), modelo=m, hoje=lambda: HOJE, agora=lambda: relogio[0]
    )
    return ag, m, relogio


async def test_agente_abre_os_uma_vez_e_nao_conta():
    backend = MockBackend()
    ag, m, relogio = novo_agente("Oi!", "Beleza.", "De novo por aqui?", backend=backend)
    await ag.responder(mensagem(THIAGO, "oi", "a1"))
    await ag.responder(mensagem(THIAGO, "tudo certo", "a2"))
    assert len(backend.atendimentos) == 1
    codigo = backend.atendimentos[0].codigo
    assert codigo.startswith("OS-") and backend.atendimentos[0].veiculo_id == "v-polo"
    sistema = m.recebidas[0][0].content
    assert codigo in sistema and "não fale dela" in sistema
    # depois do tempo de inatividade, nova OS
    relogio[0] = relogio[0] + timedelta(hours=7)
    await ag.responder(mensagem(THIAGO, "voltei", "a3"))
    assert len(backend.atendimentos) == 2 and backend.atendimentos[1].codigo != codigo


async def test_os_sobrevive_ao_reinicio_e_falha_nao_trava():
    backend = MockBackend()
    ag, _, relogio = novo_agente("Oi!", backend=backend)
    await ag.responder(mensagem(THIAGO, "oi", "b1"))
    # "reinício": sessões em memória zeradas; a OS volta do checkpoint
    ag.sessoes.clear()
    sessao = await ag._sessao("p-thiago", THIAGO)
    assert sessao.atendimento is not None
    assert sessao.atendimento.codigo == backend.atendimentos[0].codigo

    quebrado = MockBackend()

    async def falha(_):
        raise RuntimeError("api fora")

    quebrado.abrir_atendimento = falha
    ag2, m2, _ = novo_agente("Oi, tudo bem?", backend=quebrado)
    assert await ag2.responder(mensagem(THIAGO, "oi", "b2")) == "Oi, tudo bem?"
    assert "OS deste atendimento" not in m2.recebidas[0][0].content


async def test_fluxo_bloqueio_completo_pelo_agente():
    backend = MockBackend()
    ag, m, _ = novo_agente(
        chamar("diagnosticar_bloqueio"),
        "Vi aqui: foram *60 L* e o tanque do Polo leva *52 L*.\n\nRefaz com 26 a 36 L. Deu certo?",
        backend=backend,
    )
    r = await ag.responder(mensagem(THIAGO, "deu bloqueio aqui no posto", "f1"))
    assert "60 L" in r
    tool_msg = m.recebidas[1][-1]
    assert "CAPACIDADE DE TANQUE EXCEDIDA" in tool_msg.content


def test_prompt_tem_fluxos_e_tom():
    import asyncio

    ctx = asyncio.run(contexto(MockBackend(), THIAGO))
    texto = prompt_sistema(ctx)
    for trecho in (
        "diagnosticar_bloqueio",
        "checar_antes_de_abastecer",
        "pendurado",
        "Como posso ajudar?",
        "não minta",
        "sábado",
    ):
        assert trecho in texto
    assert "OS deste atendimento" not in texto  # sem OS ativa
