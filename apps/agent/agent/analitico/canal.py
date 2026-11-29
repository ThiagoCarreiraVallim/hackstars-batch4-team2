"""Interface de canal: o grafo devolve texto e artefatos; o canal desenha.

WhatsApp (`whatsapp.py`) monta texto com *negrito* e manda os arquivos (artefato `file`,
#102) como documento ou imagem. O chat web (#105) desenha cartões e gráficos com os mesmos
artefatos.
"""

from __future__ import annotations

from typing import Any, Protocol


class EnviadorMidia(Protocol):
    """Quem entrega o arquivo no canal (no WhatsApp, a Evolution: `sendMedia`)."""

    async def enviar_midia(
        self,
        numero: str,
        *,
        mediatype: str,
        mimetype: str,
        media: str,
        nome: str,
        legenda: str = "",
    ) -> Any: ...


class Canal(Protocol):
    nome: str
    # teto de caracteres da resposta do modelo neste canal
    limite: int

    def renderizar_resposta(
        self, texto: str, artefatos: list[dict[str, Any]], *, parcial: bool = False
    ) -> str: ...

    def pedir_confirmacao(self, acoes: list[dict[str, Any]]) -> str: ...

    async def enviar_arquivo(self, destino: str, arquivo: dict[str, Any]) -> bool:
        """Entrega o artefato `file` como anexo. False = não deu (o texto leva o link)."""
        ...
