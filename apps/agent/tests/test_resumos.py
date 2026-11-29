"""POST /resumos (#104): validação, idempotência por `id_evento`, consentimento e envio."""

import logging

import pytest
from apoio_agente import HOJE, modelo
from fastapi.testclient import TestClient
from pydantic import ValidationError

from agent.app import criar_app
from agent.backend.mock import MockBackend
from agent.config import Settings
from agent.core import Agente
from agent.core.gestores import RespostaUsuario
from agent.notificacoes_registro import RegistroMemoria
from agent.resumos import PedidoResumos, processar_resumos, resumidor_de

TOKEN = "token-c1-teste"
HELENA = "5566999990090"  # u-diretoria no mock (usuário do sistema, sem cadastro de condutor)
EVENTO = "resumo:mensal_diretoria:u-diretoria:2026-11-01"


def item(id_evento=EVENTO, telefone=HELENA, usuario_id="u-diretoria", tipo="mensal_diretoria"):
    return {
        "id_evento": id_evento,
        "tipo": tipo,
        "usuario_id": usuario_id,
        "telefone": "+" + telefone,
        "periodo": {"de": "2026-10-01", "ate": "2026-10-31"},
        "anterior": {"de": "2026-09-01", "ate": "2026-09-30"},
    }


class ClienteFalso:
    def __init__(self, falhar: bool = False) -> None:
        self.textos: list[tuple[str, str]] = []
        self.falhar = falhar

    async def enviar_texto(self, numero, texto, delay_ms=0):
        if self.falhar:
            raise ConnectionError("evolution fora")
        self.textos.append((numero, texto))

    async def enviar_presenca(self, numero):
        return None

    async def baixar_midia_base64(self, mensagem):
        return {}


class ResponderFalso:
    """O grafo analítico de mentira: `resumir` devolve um texto fixo (ou None)."""

    def __init__(self, texto: str | None = "*Fechamento mensal da diretoria* · outubro") -> None:
        self.texto = texto
        self.pedidos: list[tuple[str, object]] = []

    async def __call__(self, identidade, msg):
        return RespostaUsuario(texto="?")

    async def resumir(self, usuario_id, pedido):
        self.pedidos.append((usuario_id, pedido))
        if self.texto is None:
            return None
        return RespostaUsuario(texto=self.texto, ferramentas=["gastos_por_periodo"])


def montar(responder=None, consentimento=True):
    backend = MockBackend()
    backend.consentimentos["u-diretoria"] = consentimento
    agente = Agente(
        backend=backend,
        modelo=modelo(),
        hoje=lambda: HOJE,
        responder_usuario=responder if responder is not None else ResponderFalso(),
    )

    async def obter():
        return agente

    return agente, obter


async def reservado(*itens):
    registro = RegistroMemoria()
    lote = PedidoResumos.model_validate({"itens": list(itens)}).itens
    for i in lote:
        assert await registro.reservar(i.id_evento, i.tipo)
    return registro, lote


def test_pedido_valida_tipo_telefone_e_datas():
    for ruim in (
        item(tipo="outro"),
        item(telefone="12"),
        item(id_evento="com espaço"),
        {**item(), "periodo": {"de": "01/10/2026", "ate": "2026-10-31"}},
    ):
        with pytest.raises(ValidationError):
            PedidoResumos.model_validate({"itens": [ruim]})
    lido = PedidoResumos.model_validate({"itens": [item()]}).itens[0]
    assert lido.telefone == HELENA and lido.periodo.de.isoformat() == "2026-10-01"


async def test_envia_marca_e_audita_as_ferramentas():
    responder = ResponderFalso()
    agente, obter = montar(responder)
    registro, lote = await reservado(item())
    cliente = ClienteFalso()
    await processar_resumos(lote, cliente, registro, obter)
    assert cliente.textos == [(HELENA, "*Fechamento mensal da diretoria* · outubro")]
    usuario, pedido = responder.pedidos[0]
    assert usuario == "u-diretoria"
    assert pedido.telefone == HELENA  # o PDF do mensal vai para o mesmo número
    assert (pedido.tipo, pedido.id_evento, pedido.anterior.de.isoformat()) == (
        "mensal_diretoria",
        EVENTO,
        "2026-09-01",
    )
    assert registro.eventos[EVENTO][1] is not None  # marcado como enviado
    auditoria = agente.backend.perguntas[0]
    assert (auditoria.usuario_id, auditoria.tamanho, auditoria.ferramentas) == (
        "u-diretoria",
        0,
        ["gastos_por_periodo"],
    )


async def test_sem_consentimento_ou_outra_pessoa_nao_envia(caplog):
    caplog.set_level(logging.INFO)
    _, obter = montar(consentimento=False)
    registro, lote = await reservado(item(), item(id_evento="e2", usuario_id="u-outro"))
    cliente = ClienteFalso()
    await processar_resumos(lote, cliente, registro, obter)
    assert cliente.textos == []
    assert "motivo=sem_consentimento" in caplog.text and "motivo=outra_pessoa" in caplog.text
    assert HELENA not in caplog.text  # LGPD: telefone fora do log
    # fica reservado: mandar o mesmo evento de novo não muda nada
    assert EVENTO in registro.eventos


async def test_resumo_que_falha_libera_a_reserva():
    _, obter = montar(ResponderFalso(texto=None))
    registro, lote = await reservado(item())
    await processar_resumos(lote, ClienteFalso(), registro, obter)
    assert EVENTO not in registro.eventos

    _, obter = montar()
    registro, lote = await reservado(item())
    await processar_resumos(lote, ClienteFalso(falhar=True), registro, obter)
    assert EVENTO not in registro.eventos


async def test_sem_grafo_analitico_ou_sem_agente_libera_tudo(caplog):
    agente, obter = montar()
    agente.gestores.responder_usuario = lambda ident, msg: None  # mock: sem `resumir`
    assert resumidor_de(agente) is None
    registro, lote = await reservado(item())
    await processar_resumos(lote, ClienteFalso(), registro, obter)
    assert EVENTO not in registro.eventos
    assert "sem grafo analitico" in caplog.text

    async def quebra():
        raise RuntimeError("sem modelo")

    registro, lote = await reservado(item())
    await processar_resumos(lote, ClienteFalso(), registro, quebra)
    assert EVENTO not in registro.eventos


async def test_falha_ao_registrar_nao_desfaz_o_envio(caplog):
    agente, obter = montar()

    async def quebra(pergunta):
        raise RuntimeError("api fora")

    agente.backend.registrar_pergunta = quebra
    registro, lote = await reservado(item())
    cliente = ClienteFalso()
    await processar_resumos(lote, cliente, registro, obter)
    assert len(cliente.textos) == 1
    assert "resumo sem registro" in caplog.text


async def test_liberar_que_falha_so_vai_para_o_log(caplog):
    class RegistroQuebrado(RegistroMemoria):
        async def liberar(self, id_evento):
            raise RuntimeError("banco fora")

    _, obter = montar(ResponderFalso(texto=None))
    registro = RegistroQuebrado()
    lote = PedidoResumos.model_validate({"itens": [item()]}).itens
    await processar_resumos(lote, ClienteFalso(), registro, obter)
    assert "resumo sem liberar" in caplog.text


# --- rota ----------------------------------------------------------------------------


def app_resumos(**config):
    recebidos = []

    async def resumos(itens, cliente, registro):
        recebidos.extend(itens)

    config.setdefault("agente_ambiente", "producao")
    config.setdefault("notificacao_token", TOKEN)
    app = criar_app(
        settings=Settings(**config),
        cliente=ClienteFalso(),
        responder=lambda msg: None,
        resumos=resumos,
        registro=RegistroMemoria(),
    )
    return TestClient(app), recebidos


def post(http, itens, token=TOKEN):
    return http.post("/resumos", json={"itens": itens}, headers={"x-notificacao-token": token})


def test_rota_token_e_idempotencia():
    http, _ = app_resumos(notificacao_token="")
    assert post(http, [item()]).status_code == 503
    http, recebidos = app_resumos()
    assert post(http, [item()], token="errado").status_code == 401
    assert post(http, []).status_code == 422
    r = post(http, [item(), item()])  # repetido no lote
    assert r.json() == {"aceitos": 1, "ignorados": 1}
    assert post(http, [item()]).json() == {"aceitos": 0, "ignorados": 1}
    assert [i.id_evento for i in recebidos] == [EVENTO]


def test_rota_respeita_a_lista_de_numeros():
    http, recebidos = app_resumos(numeros_permitidos="5566999990001")
    assert post(http, [item()]).json() == {"aceitos": 0, "ignorados": 1}
    assert recebidos == []


async def test_resumos_padrao_usa_o_agente_do_processo(monkeypatch):
    import agent.app as modulo_app
    import agent.core as core

    _, obter = montar()
    monkeypatch.setattr(core, "obter_agente", obter)
    registro, lote = await reservado(item())
    cliente = ClienteFalso()
    await modulo_app._resumos_padrao(lote, cliente, registro)
    assert len(cliente.textos) == 1
