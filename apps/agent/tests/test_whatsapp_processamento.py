from datetime import UTC, datetime

from agent.contrato import MensagemRecebida, Midia
from agent.whatsapp.processamento import (
    DESCULPA,
    CacheDedupe,
    baloes,
    dividir_texto,
    processar,
    tempo_digitando,
)
from agent.whatsapp.webhook import MensagemEvolution


class ClienteFalso:
    def __init__(self, falhar: set[str] | None = None) -> None:
        self.falhar = falhar or set()
        self.textos: list[tuple[str, str]] = []
        self.presencas: list[str] = []
        self.midias: list[dict] = []

    async def enviar_texto(self, numero, texto, delay_ms=0):
        if "texto" in self.falhar:
            raise RuntimeError("falhou")
        self.textos.append((numero, texto))

    async def enviar_presenca(self, numero):
        if "presenca" in self.falhar:
            raise RuntimeError("falhou")
        self.presencas.append(numero)

    async def baixar_midia_base64(self, mensagem):
        if "midia" in self.falhar:
            raise RuntimeError("falhou")
        self.midias.append(mensagem)
        return {"base64": "aGk=", "mimetype": "image/png"}


def evento(midia: Midia | None = None) -> MensagemEvolution:
    msg = MensagemRecebida(
        numero="5566999990001",
        texto="oi",
        id_mensagem="ID1",
        recebida_em=datetime.now(UTC),
        midia=midia,
    )
    return MensagemEvolution(msg=msg, bruto={"key": {"id": "ID1"}, "message": {}, "pushName": "x"})


def test_dividir_texto():
    assert dividir_texto("") == []
    assert dividir_texto("  curto  ") == ["curto"]
    texto = ("a" * 30 + "\n\n") * 5
    partes = dividir_texto(texto, limite=70)
    assert all(len(p) <= 70 for p in partes)
    assert len(partes) == 3
    assert "".join(partes).replace("\n", "") == "a" * 150
    assert dividir_texto("x" * 25, limite=10) == ["x" * 10, "x" * 10, "x" * 5]
    assert dividir_texto("aa bb cc", limite=5) == ["aa bb", "cc"]


def test_dedupe_ttl_e_maximo():
    agora = [0.0]
    cache = CacheDedupe(ttl_s=10, maximo=2, relogio=lambda: agora[0])
    assert not cache.ja_visto("a")
    assert cache.ja_visto("a")
    agora[0] = 11
    assert not cache.ja_visto("a")  # expirou
    assert not cache.ja_visto("b")
    assert not cache.ja_visto("c")  # estoura o máximo: "a" sai
    assert not cache.ja_visto("a")


async def test_processar_texto():
    cliente = ClienteFalso()
    recebidas = []

    async def responder(msg):
        recebidas.append(msg)
        return "x" * 5000

    await processar(evento(), cliente, responder)
    assert cliente.presencas == ["5566999990001"]
    assert [len(t) for _, t in cliente.textos] == [3500, 1500]
    assert recebidas[0].texto == "oi"


async def test_processar_midia_baixa_base64():
    cliente = ClienteFalso()
    recebidas = []

    async def responder(msg):
        recebidas.append(msg)
        return "ok"

    await processar(evento(Midia(tipo="imagem")), cliente, responder)
    assert cliente.midias == [{"key": {"id": "ID1"}, "message": {}}]
    assert recebidas[0].midia.base64 == "aGk="
    assert recebidas[0].midia.mimetype == "image/png"


async def test_localizacao_nao_baixa():
    cliente = ClienteFalso()

    async def responder(msg):
        return ""

    await processar(evento(Midia(tipo="localizacao", latitude=1, longitude=2)), cliente, responder)
    assert cliente.midias == []
    assert cliente.textos == []  # resposta vazia não envia nada


async def test_erro_no_agente_vira_desculpa(caplog):
    cliente = ClienteFalso(falhar={"presenca"})

    async def responder(msg):
        raise ValueError("segredo 5566999990001")

    await processar(evento(), cliente, responder)
    assert cliente.textos == [("5566999990001", DESCULPA)]
    assert "5566999990001" not in caplog.text
    assert "etapa=agente" in caplog.text


async def test_erro_na_midia_e_no_envio_nao_levanta(caplog):
    cliente = ClienteFalso(falhar={"midia", "texto"})

    async def responder(msg):
        return "ok"

    await processar(evento(Midia(tipo="audio")), cliente, responder)
    assert "etapa=midia" in caplog.text
    assert "desculpa nao enviada" in caplog.text


def test_baloes_e_tempo_digitando():
    assert baloes("") == []
    assert baloes("um\n\n\ndois\n  \ntrês") == ["um", "dois", "três"]
    assert baloes("a\n\nb\n\nc\n\nd") == ["a", "b", "c\n\nd"]  # máx. 3 balões
    assert baloes("linha 1\nlinha 2") == ["linha 1\nlinha 2"]
    assert tempo_digitando("oi") == 800
    assert tempo_digitando("x" * 1000) == 3500
    assert tempo_digitando("x" * 1000, primeiro=True) == 1200


async def test_processar_envia_baloes_com_digitando():
    cliente = ClienteFalso()
    cliente.delays = []
    original = cliente.enviar_texto

    async def com_delay(numero, texto, delay_ms=0):
        cliente.delays.append(delay_ms)
        await original(numero, texto)

    cliente.enviar_texto = com_delay

    async def responder(msg):
        return "Vi aqui: 60 L no tanque de 52 L.\n\nRefaz com até 52 L. Deu certo?"

    await processar(evento(), cliente, responder)
    assert [t for _, t in cliente.textos] == [
        "Vi aqui: 60 L no tanque de 52 L.",
        "Refaz com até 52 L. Deu certo?",
    ]
    assert cliente.delays == [960, 900]  # 30 ms por caractere, mín. 800
