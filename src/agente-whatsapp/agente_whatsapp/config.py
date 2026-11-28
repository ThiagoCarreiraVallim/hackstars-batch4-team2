"""Configuração por variáveis de ambiente (ver .env.example)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openrouter_api_key: str = ""
    openrouter_model: str = "anthropic/claude-sonnet-4.5"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"

    evolution_api_url: str = "http://localhost:8080"
    evolution_api_key: str = ""
    evolution_instance: str = "frota"
    webhook_token: str = ""
    numeros_permitidos: str = ""

    backend_modo: str = "mock"
    backend_url: str = ""
    # só no mock: "telefone=pessoa_id,..." faz um número real falar como a pessoa simulada
    mock_telefones: str = ""

    # memória da conversa: vazio = só em memória; com URL = Postgres (checkpointer LangGraph)
    checkpoint_db_url: str = ""
    checkpoint_db_pool: int = 5

    @property
    def mapa_mock_telefones(self) -> dict[str, str]:
        pares = (item.split("=", 1) for item in self.mock_telefones.split(",") if "=" in item)
        return {tel.strip(): pid.strip() for tel, pid in pares if tel.strip() and pid.strip()}

    @property
    def lista_numeros_permitidos(self) -> set[str]:
        return {n.strip() for n in self.numeros_permitidos.split(",") if n.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
