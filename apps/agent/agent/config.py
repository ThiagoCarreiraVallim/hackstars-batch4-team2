"""Configuração por variáveis de ambiente (ver .env.example)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # str_strip_whitespace: tira espaços e o \r de um .env salvo no Windows das pontas de
    # toda variável de texto (chaves e tokens com \r quebram a autenticação)
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", str_strip_whitespace=True)

    openrouter_api_key: str = ""
    openrouter_model: str = "anthropic/claude-sonnet-4.5"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    # teto de tokens de saída por chamada; sem ele o OpenRouter reserva o máximo do modelo
    # (64000 no Sonnet) e responde 402 quando os créditos não cobrem a reserva
    openrouter_max_tokens: int = Field(default=2048, gt=0)
    # transcrição das mensagens de voz (mesma chave); precisa aceitar `input_audio` em OGG/Opus
    openrouter_modelo_transcricao: str = "google/gemini-2.5-flash"

    evolution_api_url: str = "http://localhost:8080"
    evolution_api_key: str = ""
    evolution_instance: str = "frota"
    webhook_token: str = ""
    # segredo do POST /lembretes/checklist (header x-lembrete-token); vazio = endpoint desligado
    lembrete_token: str = ""
    # segredo do POST /notificacoes (header x-notificacao-token, C1); vazio = endpoint desligado
    notificacao_token: str = ""
    # segredo do chat web (#105: POST /chat, header x-chat-token), igual ao AGENTE_CHAT_TOKEN
    # da apps/api; vazio = chat web desligado (503)
    chat_token: str = ""
    numeros_permitidos: str = ""
    # teste: só responde aos números de teste (lista abaixo); producao: responde a todos, ou
    # só a NUMEROS_PERMITIDOS se preenchida (o backend decide quem é cadastrado)
    agente_ambiente: Literal["teste", "producao"] = "teste"

    backend_modo: str = "mock"  # mock | api (ou http)
    backend_url: str = ""
    # API_SERVICE_TOKEN da apps/api (Authorization: Bearer); peça ao time, não versione
    backend_token: str = ""
    # só no mock: "telefone=pessoa_id,..." faz um número real falar como a pessoa simulada
    mock_telefones: str = ""

    # memória da conversa: vazio = só em memória; com URL = Postgres (checkpointer LangGraph)
    checkpoint_db_url: str = ""
    checkpoint_db_pool: int = 5

    # regras do Prime e atendimento (padrões do cliente, docs/CONHECIMENTO-CLIENTE.md)
    abastecimento_janela: str = "05:00-21:00"  # horário de Cuiabá
    setor_frota_contato: str = ""  # telefone do setor de frotas (não vai para o repositório)
    setor_frota_horario: str = "07:00-11:30,13:00-17:00"  # seg a sex
    # sem mensagem por esse tempo, a próxima conversa abre uma OS nova
    atendimento_inatividade_h: float = 6
    # agente de gestores (#100): perguntas por hora por usuário; acima disso, aviso em pt-BR
    agente_limite_perguntas_hora: int = 30
    # grafo analítico (#101): planejador de 2 a 5 passos antes de consultar (1 chamada a mais)
    agente_planejador: bool = False

    @property
    def mapa_mock_telefones(self) -> dict[str, str]:
        pares = (item.split("=", 1) for item in self.mock_telefones.split(",") if "=" in item)
        return {tel.strip(): pid.strip() for tel, pid in pares if tel.strip() and pid.strip()}

    @property
    def numeros_de_teste(self) -> set[str]:
        """Quem recebe resposta no ambiente de teste: NUMEROS_PERMITIDOS, os números de
        MOCK_TELEFONES e os telefones fictícios do mock (para o simular_mensagem.py)."""
        return self.lista_numeros_permitidos | set(self.mapa_mock_telefones) | TELEFONES_DO_MOCK

    @property
    def numeros_aceitos(self) -> set[str] | None:
        """None = aceita todos. Conjunto vazio = não responde a ninguém."""
        if self.agente_ambiente == "teste":
            return self.numeros_de_teste
        return self.lista_numeros_permitidos or None

    @property
    def lista_numeros_permitidos(self) -> set[str]:
        return {n.strip() for n in self.numeros_permitidos.split(",") if n.strip()}


# telefones fictícios do mock (condutores, gestora, gestão de frota e diretoria)
TELEFONES_DO_MOCK = frozenset(
    {
        "5566999990001",
        "5566999990002",
        "5566999990003",
        "5566999990004",
        "5566999990010",
        "5566999990099",
        "5566999990090",  # diretoria (usuário sem cadastro de condutor, #100)
    }
)


@lru_cache
def get_settings() -> Settings:
    return Settings()
