"""Pede ao agente local o lembrete do checklist semanal para um número (teste com WhatsApp real).

Uso:
    uv run python scripts/enviar_lembrete.py            # 1º número de MOCK_TELEFONES
    uv run python scripts/enviar_lembrete.py --todos    # todos de MOCK_TELEFONES
    uv run python scripts/enviar_lembrete.py --numero "(65) 99999-0000"
    uv run python scripts/enviar_lembrete.py --numero 5565999990000 --placa SBR2C34 \\
        --url http://localhost:8000

Faz o mesmo POST /lembretes/checklist que o comando da API (`pnpm lembretes:checklist`). O
número precisa existir no backend: com BACKEND_MODO=mock, ponha `MOCK_TELEFONES=<numero>=p-joao`
no .env. Não versione números reais (LGPD): passe sempre pela linha de comando.
"""

from __future__ import annotations

import argparse
import asyncio
import re

import httpx

from agent.config import get_settings


def normalizar_numero(numero: str) -> str:
    """'(65) 99999-0000' -> '5565999990000' (DDI 55 quando vier só DDD + número)."""
    digitos = re.sub(r"\D", "", numero)
    return f"55{digitos}" if len(digitos) in (10, 11) else digitos


def mascarar(numero: str) -> str:
    """LGPD: só os 4 últimos dígitos aparecem na saída."""
    return "*" * (len(numero) - 4) + numero[-4:]


async def condutores_do_mock(settings, todos: bool) -> list[dict]:
    """Números de MOCK_TELEFONES, cada um com a placa do veículo da pessoa simulada."""
    from agent.backend.mock import MockBackend

    backend = MockBackend()
    itens = []
    for telefone, pessoa_id in settings.mapa_mock_telefones.items():
        veiculo = await backend.veiculo_do_condutor(pessoa_id)
        itens.append({"telefone": telefone, "placa": veiculo.placa if veiculo else "RQX1A23"})
        if not todos:
            break
    return itens


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--numero", help="sem ele, usa o 1º número de MOCK_TELEFONES")
    parser.add_argument("--todos", action="store_true", help="todos os números de MOCK_TELEFONES")
    parser.add_argument("--placa", default="RQX1A23")  # Hilux do João (mock)
    parser.add_argument("--url", default="http://localhost:8000")
    args = parser.parse_args()
    settings = get_settings()
    if not settings.lembrete_token:
        raise SystemExit("defina LEMBRETE_TOKEN no .env (o agente também precisa dele)")
    if args.numero:
        condutores = [{"telefone": normalizar_numero(args.numero), "placa": args.placa}]
    else:
        condutores = asyncio.run(condutores_do_mock(settings, args.todos))
        if not condutores:
            raise SystemExit("passe --numero ou preencha MOCK_TELEFONES no .env")
    for c in condutores:
        print("lembrete para", mascarar(c["telefone"]), "placa", c["placa"])
    corpo = {
        "semana_inicio": "2000-01-03",  # o agente não usa o valor; só valida a data
        "condutores": condutores,
    }
    resp = httpx.post(
        f"{args.url.rstrip('/')}/lembretes/checklist",
        json=corpo,
        headers={"x-lembrete-token": settings.lembrete_token},
        timeout=15,
    )
    print(resp.status_code, resp.text)


if __name__ == "__main__":
    main()
