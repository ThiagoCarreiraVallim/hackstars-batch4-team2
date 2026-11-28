"""Conversa com o agente no terminal, sem WhatsApp.

    uv run python -m agente_whatsapp.cli --numero 5566999990001

Usa OPENROUTER_API_KEY do ambiente (ou do .env), o backend de BACKEND_MODO e, se houver,
CHECKPOINT_DB_URL para lembrar a conversa entre execuções.
Comandos: `/foto caminho.jpg [legenda]` envia uma imagem; `/sair` encerra.
"""

import argparse
import asyncio
import base64
import mimetypes
import sys
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from agente_whatsapp.contrato import MensagemRecebida, Midia, Responder

NUMERO_PADRAO = "5566999990001"  # João, condutor simulado (ver dados_simulados.json)


def montar_mensagem(numero: str, linha: str) -> MensagemRecebida:
    midia = None
    texto = linha
    if linha.startswith("/foto "):
        caminho, _, legenda = linha[6:].strip().partition(" ")
        arquivo = Path(caminho)
        midia = Midia(
            tipo="imagem",
            mimetype=mimetypes.guess_type(arquivo.name)[0] or "image/jpeg",
            base64=base64.b64encode(arquivo.read_bytes()).decode(),
            legenda=legenda or None,
        )
        texto = legenda
    return MensagemRecebida(
        numero=numero,
        nome="terminal",
        texto=texto,
        id_mensagem=f"cli-{uuid.uuid4().hex[:12]}",
        recebida_em=datetime.now(UTC),
        midia=midia,
    )


async def conversar(
    numero: str,
    responder: Responder,
    ler: Callable[[str], str] = input,
    escrever: Callable[[str], None] = print,
) -> None:
    escrever(f"Conversando como {numero}. /foto caminho [legenda] envia imagem; /sair encerra.")
    while True:
        try:
            linha = ler("você> ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if not linha:
            continue
        if linha in ("/sair", "/q"):
            break
        try:
            msg = montar_mensagem(numero, linha)
        except OSError as e:
            escrever(f"(não consegui abrir a foto: {e})")
            continue
        escrever(f"agente> {await responder(msg)}")


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Conversa com o agente da frota no terminal")
    parser.add_argument("--numero", default=NUMERO_PADRAO, help="DDI+DDD+número, só dígitos")
    args = parser.parse_args(argv)
    from agente_whatsapp.agente import encerrar, responder
    from agente_whatsapp.agente.memoria import preparar_loop_windows

    # console do Windows em cp1252 quebra com acentos/emoji da resposta
    for fluxo in (sys.stdin, sys.stdout):
        if hasattr(fluxo, "reconfigure"):
            fluxo.reconfigure(encoding="utf-8")
    preparar_loop_windows()

    async def rodar() -> None:
        try:
            await conversar(args.numero, responder)
        finally:
            await encerrar()

    asyncio.run(rodar())


if __name__ == "__main__":  # pragma: no cover
    main()
