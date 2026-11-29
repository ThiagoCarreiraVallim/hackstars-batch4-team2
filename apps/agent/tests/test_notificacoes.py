"""Avisos ativos (C1): validação do pedido, quem pode receber e envio em background."""

import logging

import pytest
from apoio_agente import ANA, HOJE, JOAO, LUCAS, modelo
from pydantic import ValidationError

from agent.backend.mock import MockBackend
from agent.backend.modelos import Pessoa, Veiculo
from agent.core import Agente
from agent.core.prompt import MARCA_AVISO
from agent.notificacoes import PedidoNotificacoes, pode_receber_aviso, processar_notificacoes
from agent.notificacoes_registro import RegistroMemoria

PRAZO = "2025-12-05T21:00:00.000Z"


class ClienteFalso:
    def __init__(self, falhar_em: str | None = None) -> None:
        self.textos: list[tuple[str, str]] = []
        self.falhar_em = falhar_em

    async def enviar_texto(self, numero, texto, delay_ms=0):
        if numero == self.falhar_em:
            raise ConnectionError("evolution fora")
        self.textos.append((numero, texto))

    async def enviar_presenca(self, numero):
        return None

    async def baixar_midia_base64(self, mensagem):
        return {}


def item(id_evento, telefone, pessoa_id, tipo="checklist_bloqueio", **dados):
    dados = dados or {"placa": "RQX1A23", "prazo": PRAZO}
    return {
        "id_evento": id_evento,
        "tipo": tipo,
        "pessoa_id": pessoa_id,
        "telefone": "+" + telefone,
        "dados": dados,
    }


def pedido(*itens):
    return PedidoNotificacoes.model_validate({"itens": list(itens)}).itens


async def preparar(itens):
    registro = RegistroMemoria()
    for i in itens:
        assert await registro.reservar(i.id_evento, i.tipo)
    agente = Agente(backend=MockBackend(), modelo=modelo(), hoje=lambda: HOJE)

    async def obter():
        return agente

    return registro, agente, obter


# --- validação ---


def test_telefone_vira_so_digitos_e_dados_por_tipo():
    [i] = pedido(item("e1", JOAO, "p-joao"))
    assert i.telefone == JOAO
    assert i.dados.prazo.utcoffset() is not None
    [f] = pedido(
        item(
            "checklist_foto_reprovada:c1:f1,f2",
            JOAO,
            "p-joao",
            tipo="checklist_foto_reprovada",
            placa="rqx-1a23",
            checklist_id="c1",
            posicoes=["traseira"],
        )
    )
    assert f.dados.placa == "RQX1A23"


@pytest.mark.parametrize(
    "ruim",
    [
        item("e1", JOAO, "p-joao", tipo="desconhecido"),
        item("e1", JOAO, "p-joao", placa="XX", prazo=PRAZO),
        item("e1", JOAO, "p-joao", placa="RQX1A23", prazo="2025-12-05T17:00:00"),
        item("e 1", JOAO, "p-joao"),
        item("e1", "123", "p-joao"),
        item("e1", JOAO, "p-joao", tipo="chamado_atualizado", placa="RQX1A23", prazo=PRAZO),
    ],
)
def test_pedido_invalido(ruim):
    with pytest.raises(ValidationError):
        pedido(ruim)


def test_lista_vazia_invalida():
    with pytest.raises(ValidationError):
        pedido()


# --- quem pode receber ---


def _pessoa(papel, filial="f-sinop", deps=None):
    return Pessoa(
        id="p", nome="Teste", telefone="5566999990077", papel=papel, filial_id=filial,
        departamento_ids=deps,
    )  # fmt: skip


def _veiculo(filial="f-sinop", dep="d-operacoes"):
    return Veiculo(
        id="v", placa="ABC1D23", marca="M", modelo="X", filial_id=filial, situacao="ativo",
        km_atual=0, departamento_id=dep,
    )  # fmt: skip


def test_pode_receber_aviso():
    ops = ["d-operacoes"]
    assert pode_receber_aviso(_pessoa("gestao_frota", "f-outra"), _veiculo())
    assert pode_receber_aviso(_pessoa("diretoria", "f-outra"), _veiculo())
    assert pode_receber_aviso(_pessoa("condutor", "f-outra"), _veiculo())
    assert pode_receber_aviso(_pessoa("gestor_filial", deps=ops), _veiculo())
    assert pode_receber_aviso(_pessoa("gestor_filial"), _veiculo(dep=None))
    assert pode_receber_aviso(_pessoa("gestor_filial", deps=[]), _veiculo())
    assert not pode_receber_aviso(_pessoa("gestor_filial", deps=ops), _veiculo(dep="d-comercial"))
    assert not pode_receber_aviso(_pessoa("gestor_filial", deps=ops), _veiculo(dep=None))
    assert not pode_receber_aviso(_pessoa("gestor_filial", "f-outra"), _veiculo())


# --- envio em background ---


async def test_bloqueio_respeita_departamento_da_gestora():
    itens = pedido(
        item("b:s10:ana", ANA, "p-ana", placa="QBF3D45", prazo=PRAZO),  # d-comercial: fora
        item("b:hilux:ana", ANA, "p-ana", placa="RQX1A23", prazo=PRAZO),  # d-operacoes
        item("b:s10:lucas", LUCAS, "p-lucas", placa="QBF3D45", prazo=PRAZO),  # gestao_frota
    )
    registro, _, obter = await preparar(itens)
    cliente = ClienteFalso()
    await processar_notificacoes(itens, cliente, registro, obter)
    assert [(n, "*RQX1A23*" in t or "*QBF3D45*" in t) for n, t in cliente.textos] == [
        (ANA, True),
        (LUCAS, True),
    ]
    assert "*RQX1A23*" in cliente.textos[0][1]
    # a reserva do item fora do escopo fica: reenviar não muda o resultado
    assert not await registro.reservar("b:s10:ana", "checklist_bloqueio")


def _recusado(motivo="Fotos de outro veículo"):
    return item(
        "checklist_recusado:c1:p-joao",
        JOAO,
        "p-joao",
        tipo="checklist_recusado",
        placa="rqx-1a23",
        checklist_id="c1",
        motivo=motivo,
    )


async def test_checklist_recusado_avisa_o_condutor():
    itens = pedido(_recusado())
    assert itens[0].dados.placa == "RQX1A23"
    registro, _, obter = await preparar(itens)
    cliente = ClienteFalso()
    await processar_notificacoes(itens, cliente, registro, obter)
    assert cliente.textos == [
        (
            JOAO,
            "Seu checklist do veículo *RQX1A23* foi recusado: Fotos de outro veículo. "
            "Faça um novo pelo app.",
        )
    ]


def test_checklist_recusado_exige_motivo():
    with pytest.raises(ValidationError):
        pedido(_recusado(motivo="ruim"))


async def test_emprestimo_chega_a_gestora_de_outro_departamento():
    # F01 (#45): o veículo emprestado é de outro setor; a API já escolheu quem recebe
    itens = pedido(
        item(
            "emprestimo:e1:emprestado:p-ana",
            ANA,
            "p-ana",
            tipo="emprestimo_atualizado",
            codigo="EMP-0002",
            situacao="emprestado",
            placa="QBF3D45",  # d-comercial: fora dos setores da Ana
            departamento_destino="Serviços",
            devolucao_prevista="2025-12-05T21:00:00Z",
            papel_destinatario="solicitante",
        ),
    )
    registro, _, obter = await preparar(itens)
    cliente = ClienteFalso()
    await processar_notificacoes(itens, cliente, registro, obter)
    assert cliente.textos == [
        (ANA, "*QBF3D45* emprestado ao Serviços (*EMP-0002*). Devolução prevista: 05/12 às 17:00.")
    ]


async def test_pessoa_trocada_ou_sem_veiculo_nao_envia():
    itens = pedido(
        item("e1", JOAO, "p-maria"),
        item("e2", "5566999990055", "p-joao"),
        item("e3", JOAO, "p-joao", placa="XYZ4E56", prazo=PRAZO),
        item(
            "e4",
            ANA,
            "p-ana",
            tipo="checklist_foto_reprovada",
            placa="RQX1A23",
            checklist_id="c1",
            posicoes=["frente"],
        ),
    )
    registro, _, obter = await preparar(itens)
    cliente = ClienteFalso()
    await processar_notificacoes(itens, cliente, registro, obter)
    assert cliente.textos == []


async def test_falha_libera_reserva_e_nao_para_o_lote(caplog):
    caplog.set_level(logging.INFO)
    itens = pedido(
        item("checklist_bloqueio:v-hilux:p-joao", JOAO, "p-joao"),
        item(
            "chamado_atualizado:CH-1:p-lucas",
            LUCAS,
            "p-lucas",
            tipo="chamado_atualizado",
            protocolo="CH-1",
            status="resolvido",
        ),
    )
    registro, agente, obter = await preparar(itens)
    cliente = ClienteFalso(falhar_em=JOAO)
    await processar_notificacoes(itens, cliente, registro, obter)
    assert cliente.textos == [(LUCAS, "Seu chamado *CH-1* está resolvido.")]
    assert await registro.reservar(itens[0].id_evento, itens[0].tipo)  # liberada
    assert not await registro.reservar(itens[1].id_evento, itens[1].tipo)  # enviada
    assert "aviso falhou item=0 tipo=checklist_bloqueio erro=ConnectionError" in caplog.text
    assert "avisos enviados=1 total=2" in caplog.text
    for proibido in (JOAO, LUCAS, "Lucas", "João", "p-joao", "CH-1", "v-hilux"):
        assert proibido not in caplog.text

    estado = await agente.grafo.aget_state({"configurable": {"thread_id": LUCAS}})
    msgs = estado.values["messages"]
    assert msgs[-2].content == MARCA_AVISO
    assert msgs[-1].content == "Seu chamado *CH-1* está resolvido."


async def test_sem_agente_libera_tudo(caplog):
    itens = pedido(item("e1", JOAO, "p-joao"))
    registro = RegistroMemoria()
    await registro.reservar("e1", "checklist_bloqueio")

    async def quebrado():
        raise RuntimeError("sem llm")

    await processar_notificacoes(itens, ClienteFalso(), registro, quebrado)
    assert await registro.reservar("e1", "checklist_bloqueio")
    assert "avisos sem agente erro=RuntimeError" in caplog.text
