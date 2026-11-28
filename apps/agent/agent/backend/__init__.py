"""Backend da frota: `MockBackend` (dados simulados) ou `HttpBackend` (API REST)."""

from agent.backend.base import BackendFrota
from agent.backend.http import HttpBackend
from agent.backend.mock import MockBackend
from agent.config import Settings


def criar_backend(settings: Settings) -> BackendFrota:
    """BACKEND_MODO=mock (padrão) ou api/http (exige BACKEND_URL; BACKEND_TOKEN = token)."""
    modo = settings.backend_modo.strip().lower()
    if modo == "mock":
        return MockBackend(apelidos=settings.mapa_mock_telefones)
    if modo in ("api", "http"):
        if not settings.backend_url:
            raise ValueError(f"BACKEND_MODO={modo} exige BACKEND_URL")
        return HttpBackend(settings.backend_url, token=settings.backend_token or None)
    raise ValueError(f"BACKEND_MODO desconhecido: {settings.backend_modo!r}")


__all__ = ["BackendFrota", "HttpBackend", "MockBackend", "criar_backend"]
