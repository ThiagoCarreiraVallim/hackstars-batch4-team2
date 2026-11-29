"""Transcrição das mensagens de voz (pt-BR) pelo OpenRouter, com a mesma chave do agente.

Usa Chat Completions com `input_audio` (o Responses API só aceita wav/mp3; o Chat
Completions repassa o formato ao provedor e o Gemini lê OGG/Opus do WhatsApp direto, sem
converter). O áudio só passa pela memória: nada vai para disco, log ou checkpoint.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable

import httpx

from agent.config import Settings

# (base64, mimetype) → texto transcrito; levanta exceção se não deu para transcrever
Transcrever = Callable[[str, str | None], Awaitable[str]]

INAUDIVEL = "[inaudivel]"
PROMPT = (
    "Você transcreve mensagens de voz do WhatsApp de colaboradores de uma frota, em português "
    "do Brasil. Escreva exatamente o que a pessoa falou, palavra por palavra, sem resumir, sem "
    "corrigir o sentido, sem traduzir e sem responder ou comentar o conteúdo. Use pontuação "
    "normal. Escreva números, quilometragens, litros e valores em algarismos (ex.: 45.200 km, "
    "52 litros) e placas em letras e números juntos (ex.: RQX1A23). Devolva só a transcrição, "
    f"sem aspas nem prefixo. Se não houver fala compreensível, devolva só {INAUDIVEL}."
)
# mimetype do WhatsApp → `input_audio.format`; PTT é "audio/ogg; codecs=opus"
FORMATOS = {
    "audio/ogg": "ogg",
    "audio/opus": "ogg",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/mp4": "m4a",
    "audio/m4a": "m4a",
    "audio/x-m4a": "m4a",
    "audio/aac": "aac",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/flac": "flac",
}


class TranscricaoVazia(Exception):
    """O modelo não achou fala no áudio (ou devolveu nada)."""


def formato_audio(mimetype: str | None) -> str:
    base = (mimetype or "").split(";", 1)[0].strip().lower()
    return FORMATOS.get(base, "ogg")


def criar_transcritor(settings: Settings, timeout_s: float = 45) -> Transcrever | None:
    """Transcritor do OpenRouter; None sem OPENROUTER_API_KEY (o áudio segue sem texto)."""
    if not settings.openrouter_api_key:
        return None
    url = settings.openrouter_base_url.rstrip("/") + "/chat/completions"
    cabecalhos = {"Authorization": f"Bearer {settings.openrouter_api_key}"}
    modelo = settings.openrouter_modelo_transcricao

    async def transcrever(base64: str, mimetype: str | None) -> str:
        corpo = {
            "model": modelo,
            "temperature": 0,
            "max_tokens": 2000,
            "messages": [
                {"role": "system", "content": PROMPT},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Transcreva esta mensagem de voz."},
                        {
                            "type": "input_audio",
                            "input_audio": {"data": base64, "format": formato_audio(mimetype)},
                        },
                    ],
                },
            ],
        }
        async with httpx.AsyncClient(timeout=timeout_s) as cliente:
            resp = await cliente.post(url, json=corpo, headers=cabecalhos)
        resp.raise_for_status()
        texto = (resp.json()["choices"][0]["message"].get("content") or "").strip()
        if not texto or INAUDIVEL in texto.casefold():
            raise TranscricaoVazia
        return texto

    return transcrever
