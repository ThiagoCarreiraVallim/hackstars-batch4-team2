"""Backend da frota: `MockBackend` (dados simulados) ou `HttpBackend` (API REST)."""

from agente_whatsapp.backend.base import BackendFrota
from agente_whatsapp.backend.http import HttpBackend
from agente_whatsapp.backend.mock import MockBackend
from agente_whatsapp.config import Settings


def criar_backend(settings: Settings) -> BackendFrota:
    """BACKEND_MODO=mock (padrão) ou http (exige BACKEND_URL)."""
    modo = settings.backend_modo.strip().lower()
    if modo == "mock":
        return MockBackend(apelidos=settings.mapa_mock_telefones)
    if modo == "http":
        if not settings.backend_url:
            raise ValueError("BACKEND_MODO=http exige BACKEND_URL")
        return HttpBackend(settings.backend_url)
    raise ValueError(f"BACKEND_MODO desconhecido: {settings.backend_modo!r}")


__all__ = ["BackendFrota", "HttpBackend", "MockBackend", "criar_backend"]
