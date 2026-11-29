"""Cliente assíncrono da Evolution API v2 (header `apikey`).

Só o que o agente usa: texto, arquivo (`sendMedia`), presença "digitando", mídia em base64,
webhook e instância.
Referência: https://doc.evolution-api.com (v2).
"""

from __future__ import annotations

from typing import Any

import httpx

from agent.config import Settings

EVENTOS_WEBHOOK = ["MESSAGES_UPSERT"]


class EvolutionError(RuntimeError):
    """Resposta de erro da Evolution API (status HTTP fora de 2xx)."""

    def __init__(self, status: int, caminho: str, corpo: str) -> None:
        super().__init__(f"Evolution API {status} em {caminho}: {corpo[:300]}")
        self.status = status
        self.caminho = caminho
        self.corpo = corpo


class EvolutionClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        instancia: str,
        *,
        http: httpx.AsyncClient | None = None,
        timeout: float = 30.0,
    ) -> None:
        self.instancia = instancia
        self._http = http or httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            headers={"apikey": api_key},
            timeout=timeout,
        )

    @classmethod
    def from_settings(cls, settings: Settings) -> EvolutionClient:
        return cls(
            settings.evolution_api_url, settings.evolution_api_key, settings.evolution_instance
        )

    async def fechar(self) -> None:
        await self._http.aclose()

    async def _req(self, metodo: str, caminho: str, json: dict[str, Any] | None = None) -> Any:
        resp = await self._http.request(metodo, caminho, json=json)
        if resp.status_code >= 400:
            raise EvolutionError(resp.status_code, caminho, resp.text)
        if not resp.content:
            return {}
        return resp.json()

    async def enviar_texto(self, numero: str, texto: str, delay_ms: int = 0) -> dict[str, Any]:
        """`delay_ms` > 0: o WhatsApp mostra "digitando..." por esse tempo antes do texto."""
        corpo: dict[str, Any] = {"number": numero, "text": texto}
        if delay_ms > 0:
            corpo["delay"] = delay_ms
        return await self._req("POST", f"/message/sendText/{self.instancia}", corpo)

    async def enviar_midia(
        self,
        numero: str,
        *,
        mediatype: str,
        mimetype: str,
        media: str,
        nome: str,
        legenda: str = "",
    ) -> dict[str, Any]:
        """Documento, imagem ou vídeo (`mediatype`). `media` é URL (a Evolution baixa) ou
        base64; `nome` aparece como nome do arquivo no WhatsApp."""
        corpo: dict[str, Any] = {
            "number": numero,
            "mediatype": mediatype,
            "mimetype": mimetype,
            "media": media,
            "fileName": nome,
        }
        if legenda:
            corpo["caption"] = legenda
        return await self._req("POST", f"/message/sendMedia/{self.instancia}", corpo)

    async def enviar_presenca(
        self, numero: str, presenca: str = "composing", delay_ms: int = 1200
    ) -> dict[str, Any]:
        return await self._req(
            "POST",
            f"/chat/sendPresence/{self.instancia}",
            {"number": numero, "presence": presenca, "delay": delay_ms},
        )

    async def baixar_midia_base64(
        self, mensagem: dict[str, Any], converter_mp4: bool = False
    ) -> dict[str, Any]:
        """`mensagem` é o `data` do webhook (com `key` e `message`) ou só `{"key": {"id": ...}}`.

        Devolve `{base64, mimetype, mediaType, fileName, ...}`.
        """
        return await self._req(
            "POST",
            f"/chat/getBase64FromMediaMessage/{self.instancia}",
            {"message": mensagem, "convertToMp4": converter_mp4},
        )

    async def configurar_webhook(
        self,
        url: str,
        eventos: list[str] | None = None,
        headers: dict[str, str] | None = None,
        base64: bool = False,
    ) -> dict[str, Any]:
        webhook: dict[str, Any] = {
            "enabled": True,
            "url": url,
            "byEvents": False,
            "base64": base64,
            "events": eventos or EVENTOS_WEBHOOK,
        }
        if headers:
            webhook["headers"] = headers
        return await self._req("POST", f"/webhook/set/{self.instancia}", {"webhook": webhook})

    async def criar_instancia(self, qrcode: bool = True) -> dict[str, Any]:
        return await self._req(
            "POST",
            "/instance/create",
            {"instanceName": self.instancia, "qrcode": qrcode, "integration": "WHATSAPP-BAILEYS"},
        )

    async def conectar(self, numero: str | None = None) -> dict[str, Any]:
        """QR (`code`/`base64`) e, se `numero` vier, código de pareamento (`pairingCode`)."""
        caminho = f"/instance/connect/{self.instancia}"
        if numero:
            caminho += f"?number={numero}"
        return await self._req("GET", caminho)

    async def estado_conexao(self) -> dict[str, Any]:
        return await self._req("GET", f"/instance/connectionState/{self.instancia}")
