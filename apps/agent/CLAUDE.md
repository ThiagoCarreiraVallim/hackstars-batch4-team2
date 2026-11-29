# apps/agent — agente de WhatsApp (Python)

Serviço Python 3.12 com uv, fora do workspace pnpm. A Evolution API v2 chama o webhook
(FastAPI), o agente LangGraph responde e o texto volta pela Evolution. Detalhes no `README.md`.

- Comandos (nesta pasta): `uv sync`, `uv run ruff check .`, `uv run ruff format .`,
  `uv run pytest` (cobertura mínima de 80 %). Docker: `docker compose up -d --build`.
- `contrato.py` é a fronteira entre `whatsapp/` e `core/`: nenhum lado importa detalhes do
  outro. Não mude os campos de `MensagemRecebida` sem combinar com quem mexe no agente.
- `whatsapp/`: cliente da Evolution (`evolution.py`), parser do `messages.upsert`
  (`webhook.py`), fluxo em background (`processamento.py`) e transcrição de voz
  (`transcricao.py`: áudio vira `texto` e sai de `midia` antes do agente). Payload novo da Evolution =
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
  As respostas vêm do `ResponderUsuario`. O condutor não muda.
- Grafo analítico (#101, `analitico/`): responde aos gestores com consentimento, pelo `/mcp`
  da API com o token delegado da pessoa (só com `BACKEND_MODO=api`; no mock fica o aviso "em
  breve"). O token fica no runtime context (`ContextoAnalitico`), nunca no estado nem no
  checkpoint. Artefatos (`structuredContent`) ficam no estado, fora do contexto do modelo; o
  canal desenha (`analitico/whatsapp.py`). Artefato `file` (`gerar_relatorio` XLSX/PDF e
  `gerar_grafico` PNG, #102) sai como anexo pela Evolution (`sendMedia`, documento ou imagem)
  antes do texto; se falhar, o link vai no texto. Escrita (CONFIRMABLE: `aprovar_checklists`,
  `fixar_no_painel` e `criar_dashboard` (#107), pelas rotas REST) para no `portao` (interrupt + sim/não). Roteamento por
  papel em `core/roteamento.py`: "modo gestor" / "modo condutor" para quem tem os dois.
  Testes com `tests/apoio_analitico.py` (MCP e delegador falsos).
- Gráficos do chat web (#134): ferramenta local `montar_grafico` (`analitico/graficos.py`, tipo
  `local` no catálogo, só com `origem = "web"`) copia os números de um cartão da conversa
  (`fonte` = `tool_call_id`) e devolve `bars`/`series` com `visual`; nunca recebe número do
  modelo. Regras do tipo espelhadas em `analitico/artefatos.py` (`visuais_permitidos`, paridade
  com o TypeScript em `tests/test_analitico_graficos.py`). No WhatsApp o gráfico segue o PNG
  do `gerar_grafico` (barras ou linha) e o canal ignora `visual`.
- Resumos agendados (#104): `POST /resumos` (`agent/resumos.py`, token e registro do C1) →
  `ResponderAnalitico.resumir` (pergunta fixa de `analitico/resumos.py`, thread
  `analitico:resumo:<id_evento>` apagada no fim, `somente_leitura`). Comandos "assinar resumo
  semanal" / "parar resumos" / "meus resumos" em `analitico/assinaturas.py` (`PUT
/agente/assinaturas` com o token delegado).
- Avaliação do analítico (#103): `eval/analitico/` (casos, cassetes, catálogo) e
  `agent/eval/analitico/` (cenário, checks, runner). Só dados simulados. `--rapido` roda no
  CI e falha abaixo de 100 % em `lgpd`/`escopo`; `--completo` (OpenRouter) é para pessoa
  rodar. Mudou o `/mcp`: regrave `catalogo.json` (ver o README de lá).
- Chat web (#105): `POST /chat` e `GET /chat/conversas/{id}` em `chat_web.py` (só a API
  chama: `x-chat-token` = `CHAT_TOKEN` + Bearer do token delegado; identidade pelo `GET /me`).
  Mesmo grafo, `CanalWeb` e `ChatWeb` em `analitico/web.py`; thread
  `analitico:web:<usuario_id>:<conversa_id>`. Contrato SSE em `analitico/eventos.py`, espelhado
  em `packages/domain/src/assistente.ts`: mudou o fio, regrave o transcript com
  `ATUALIZAR_CONTRATO=1` (`tests/test_analitico_eventos.py`) e ajuste o TypeScript.
