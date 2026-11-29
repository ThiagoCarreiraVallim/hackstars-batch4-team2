from agent.config import Settings


def test_credenciais_sem_cr_nem_espacos_nas_pontas(monkeypatch):
    # .env salvo no Windows: \r no fim de cada valor
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-exemplo\r")
    monkeypatch.setenv("EVOLUTION_API_KEY", " chave-evolution \r")
    monkeypatch.setenv("WEBHOOK_TOKEN", "webhook\r")
    monkeypatch.setenv("NOTIFICACAO_TOKEN", "aviso\r")
    monkeypatch.setenv("LEMBRETE_TOKEN", "lembrete\r")
    monkeypatch.setenv("CHAT_TOKEN", "chat\r")
    monkeypatch.setenv("BACKEND_TOKEN", "token-de-servico\r\n")
    monkeypatch.setenv("BACKEND_URL", "http://api:4000\r")

    s = Settings(_env_file=None)

    assert s.openrouter_api_key == "sk-or-exemplo"
    assert s.evolution_api_key == "chave-evolution"
    assert s.webhook_token == "webhook"
    assert s.notificacao_token == "aviso"
    assert s.lembrete_token == "lembrete"
    assert s.chat_token == "chat"
    assert s.backend_token == "token-de-servico"
    assert s.backend_url == "http://api:4000"


def test_so_cr_vira_vazio(monkeypatch):
    monkeypatch.setenv("NOTIFICACAO_TOKEN", "\r")
    assert Settings(_env_file=None).notificacao_token == ""
