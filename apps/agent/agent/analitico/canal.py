"""Interface de canal: o grafo devolve texto e artefatos; o canal desenha.

WhatsApp (`whatsapp.py`) monta texto com *negrito*. O chat web (#105) desenha cartões e
gráficos com os mesmos artefatos.
"""

from __future__ import annotations

from typing import Any, Protocol


class Canal(Protocol):
    nome: str
    # teto de caracteres da resposta do modelo neste canal
    limite: int

    def renderizar_resposta(
        self, texto: str, artefatos: list[dict[str, Any]], *, parcial: bool = False
    ) -> str: ...

    def pedir_confirmacao(self, acoes: list[dict[str, Any]]) -> str: ...

    def enviar_arquivo(self, url: str, nome: str) -> str: ...
