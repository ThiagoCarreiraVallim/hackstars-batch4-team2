"""Cria a instância na Evolution API, mostra o QR/código para parear e configura o webhook.

Uso (em apps/agent, com o .env preenchido):
    uv run python scripts/configurar_evolution.py
    uv run python scripts/configurar_evolution.py --numero 5566999990000   # código de pareamento
    uv run python scripts/configurar_evolution.py --webhook-url http://host.docker.internal:8000/webhook/evolution
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import tempfile
from pathlib import Path

from agent.config import get_settings
from agent.whatsapp.evolution import EVENTOS_WEBHOOK, EvolutionClient, EvolutionError

WEBHOOK_PADRAO = "http://agente:8000/webhook/evolution"  # nome do serviço no docker-compose


def salvar_qr(dados: dict, destino: Path) -> bool:
    b64 = dados.get("base64") or (dados.get("qrcode") or {}).get("base64")
    if not b64:
        return False
    destino.write_bytes(base64.b64decode(b64.split(",", 1)[-1]))
    return True


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--webhook-url", default=WEBHOOK_PADRAO)
    parser.add_argument("--numero", help="número do chip (só dígitos) para código de pareamento")
    parser.add_argument(
        "--qr",
        default=str(Path(tempfile.gettempdir()) / "qrcode.png"),
        help="arquivo onde salvar o QR (padrão: pasta temporária, gravável no container)",
    )
    args = parser.parse_args()

    settings = get_settings()
    if not settings.evolution_api_key:
        raise SystemExit("EVOLUTION_API_KEY vazio: preencha o .env")
    cliente = EvolutionClient.from_settings(settings)
    try:
        try:
            await cliente.criar_instancia()
            print(f"Instância '{cliente.instancia}' criada.")
        except EvolutionError as exc:
            if exc.status not in (400, 403, 409):
                raise
            print(f"Instância '{cliente.instancia}' já existe; seguindo.")

        estado = (await cliente.estado_conexao()).get("instance", {}).get("state")
        if estado == "open":
            print("WhatsApp já conectado.")
        else:
            dados = await cliente.conectar(args.numero)
            if dados.get("pairingCode"):
                print(f"Código de pareamento: {dados['pairingCode']}")
                print("WhatsApp > Aparelhos conectados > Conectar com número de telefone.")
            if salvar_qr(dados, Path(args.qr)):
                print(f"QR salvo em {args.qr}: WhatsApp > Aparelhos conectados > Conectar.")
            elif dados.get("code"):
                print(f"QR (texto, gere a imagem em qualquer leitor): {dados['code']}")
            print(f"Ou abra o manager: {settings.evolution_api_url.rstrip('/')}/manager")

        headers = {"x-webhook-token": settings.webhook_token} if settings.webhook_token else None
        await cliente.configurar_webhook(args.webhook_url, EVENTOS_WEBHOOK, headers=headers)
        print(f"Webhook -> {args.webhook_url} (eventos: {', '.join(EVENTOS_WEBHOOK)})")
    finally:
        await cliente.fechar()


if __name__ == "__main__":
    asyncio.run(main())
