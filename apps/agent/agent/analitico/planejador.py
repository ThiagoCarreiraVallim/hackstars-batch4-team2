"""Plano de um pedido de vários passos (opcional, `AGENTE_PLANEJADOR=1`).

Custa uma chamada a mais ao modelo por pergunta, por isso fica desligado por padrão. O plano
vem em JSON por texto (não por saída estruturada do provedor); plano que não parseia é
plano nenhum e a conversa segue sem ele.
"""

from __future__ import annotations

import json
import re

MIN_PASSOS = 2
MAX_PASSOS = 5

SISTEMA = (
    "Você planeja o trabalho de um assistente de gestão de frota. Dado o pedido da pessoa, "
    'responda SÓ um JSON no formato {"passos": ["passo curto", ...]}. Use de 2 a 5 passos '
    "quando o pedido exigir várias consultas (ex.: comparar filiais, montar um resumo). Para "
    'pedido simples, de uma consulta só, responda {"passos": []}. Passos em português, no '
    "imperativo, com até 8 palavras."
)

_JSON = re.compile(r"\{.*\}", re.DOTALL)


def ler_plano(bruto: str) -> list[str]:
    achado = _JSON.search(bruto or "")
    if not achado:
        return []
    try:
        lido: object = json.loads(achado.group(0))
    except ValueError:
        return []
    passos = lido.get("passos") if isinstance(lido, dict) else None
    if not isinstance(passos, list):
        return []
    limpos = [str(p).strip()[:80] for p in passos if isinstance(p, str) and p.strip()]
    if len(limpos) < MIN_PASSOS:
        return []
    return limpos[:MAX_PASSOS]
