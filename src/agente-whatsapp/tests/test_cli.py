import base64

from agente_whatsapp import cli


async def test_conversar(tmp_path):
    foto = tmp_path / "painel.jpg"
    foto.write_bytes(b"jpeg")
    entradas = iter(["", "oi", f"/foto {foto} km do painel", "/foto nao-existe.jpg", "/sair"])
    saidas: list[str] = []
    recebidas = []

    async def responder(msg):
        recebidas.append(msg)
        return f"eco {msg.texto}"

    await cli.conversar("5566999990001", responder, lambda _: next(entradas), saidas.append)
    assert "agente> eco oi" in saidas
    assert recebidas[1].midia.base64 == base64.b64encode(b"jpeg").decode()
    assert recebidas[1].texto == "km do painel"
    assert any("não consegui abrir" in s for s in saidas)
    assert all(m.id_mensagem.startswith("cli-") for m in recebidas)


async def test_conversar_eof():
    def ler(_):
        raise EOFError

    async def responder(msg):  # pragma: no cover
        return ""

    await cli.conversar("1", responder, ler, lambda _: None)


def test_main(monkeypatch):
    chamado = {}

    async def falso(numero, responder):
        chamado["numero"] = numero

    monkeypatch.setattr(cli, "conversar", falso)
    cli.main(["--numero", "5566999990002"])
    assert chamado["numero"] == "5566999990002"
