"""Manda um `messages.upsert` falso para o webhook local (teste sem WhatsApp).

Uso:
    uv run python scripts/simular_mensagem.py "qual o km do caminhão ABC1D23?"
    uv run python scripts/simular_mensagem.py --numero 5566999990001 \\
        --url http://localhost:8000/webhook/evolution "oi"

A resposta do agente é enviada à Evolution API configurada no .env (se ela não estiver no ar, o
erro aparece só no log do agente).
"""

from __future__ import annotations

import argparse
import time
import uuid

import httpx

from agente_whatsapp.config import get_settings


def montar_payload(numero: str, texto: str, nome: str, instancia: str) -> dict:
    return {
        "event": "messages.upsert",
        "instance": instancia,
        "data": {
            "key": {
                "remoteJid": f"{numero}@s.whatsapp.net",
                "fromMe": False,
                "id": f"SIM{uuid.uuid4().hex[:16].upper()}",
            },
            "pushName": nome,
            "message": {"conversation": texto},
            "messageType": "conversation",
            "messageTimestamp": int(time.time()),
        },
        "sender": f"{numero}@s.whatsapp.net",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("texto")
    parser.add_argument("--numero", default="5566999990001")  # João (mock)
    parser.add_argument("--nome", default="Condutor Simulado")
    parser.add_argument("--url", default="http://localhost:8000/webhook/evolution")
    args = parser.parse_args()

    settings = get_settings()
    headers = {"x-webhook-token": settings.webhook_token} if settings.webhook_token else {}
    payload = montar_payload(args.numero, args.texto, args.nome, settings.evolution_instance)
    resp = httpx.post(args.url, json=payload, headers=headers, timeout=10)
    print(resp.status_code, resp.text)


if __name__ == "__main__":
    main()
