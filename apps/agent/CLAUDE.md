# apps/agent — agente de WhatsApp (Python)

Serviço Python 3.12 com uv, fora do workspace pnpm. A Evolution API v2 chama o webhook
(FastAPI), o agente LangGraph responde e o texto volta pela Evolution. Detalhes no `README.md`.

- Comandos (nesta pasta): `uv sync`, `uv run ruff check .`, `uv run ruff format .`,
  `uv run pytest` (cobertura mínima de 80 %). Docker: `docker compose up -d --build`.
- `contrato.py` é a fronteira entre `whatsapp/` e `core/`: nenhum lado importa detalhes do
  outro. Não mude os campos de `MensagemRecebida` sem combinar com quem mexe no agente.
- `whatsapp/`: cliente da Evolution (`evolution.py`), parser do `messages.upsert`
  (`webhook.py`) e fluxo em background (`processamento.py`). Payload novo da Evolution =
  fixture em `tests/fixtures/` (dados simulados) + teste.
- `app.py` usa `criar_app(settings=, cliente=, responder=)`: nos testes injete falsos; nada de
  rede (Evolution com `respx`).
- Memória: `core/memoria.py` (checkpointer). `CHECKPOINT_DB_URL` = Postgres; vazio =
  `MemorySaver`. O registro pendente (R10) vai no estado do grafo (`pendente`), não só na
  sessão em memória. Teste com banco real: `CHECKPOINT_DB_URL_TESTE`.
- LGPD: log só com id da mensagem, etapa e tipo do erro. Nunca número, nome ou texto.
- Variável nova vai no `.env.example`; não leia o `.env` real.
- Commits com escopo `agente`.
- Gestores (#100): quem não é condutor (`pessoa_por_telefone` = None) passa por
  `core/gestores.py` (`GET /agente/identidade`): termo LGPD no 1º contato, SIM ativa e SAIR
  revoga, `AGENTE_LIMITE_PERGUNTAS_HORA` (30) por usuário e `agente.pergunta` na auditoria.
  As respostas vêm do `ResponderUsuario` (o grafo analítico é da #101). O condutor não muda.
