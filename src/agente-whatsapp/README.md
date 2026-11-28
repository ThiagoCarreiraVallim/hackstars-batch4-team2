# Agente de WhatsApp da frota

Condutores e gestores mandam mensagem no WhatsApp; a **Evolution API v2** entrega o evento ao
webhook deste serviço (FastAPI), o agente (`agente_whatsapp/agente`, LangGraph + OpenRouter)
consulta ou capta dados da frota e a resposta volta pelo mesmo número.

```
WhatsApp ──► Evolution API ──webhook messages.upsert──► POST /webhook/evolution
                 ▲                                          │ 200 na hora
                 │                                          ▼ (background)
                 └──── sendText ◄── responder(msg) ◄── mídia em base64 ◄── "digitando"
```

| Módulo                      | O quê                                                            |
| --------------------------- | ---------------------------------------------------------------- |
| `whatsapp/evolution.py`     | cliente httpx da Evolution (texto, presença, mídia, webhook, QR) |
| `whatsapp/webhook.py`       | `messages.upsert` → `MensagemRecebida`; filtros e allowlist      |
| `whatsapp/processamento.py` | fluxo em background, dedupe com TTL, quebra em partes de 3500    |
| `app.py`                    | FastAPI: `POST /webhook/evolution`, `GET /saude`                 |
| `contrato.py`               | contrato entre a integração e o agente (não mude os campos)      |

## Rodar local com uv

```bash
cd src/agente-whatsapp
cp .env.example .env          # preencha as chaves (nunca versione o .env)
uv sync
uv run uvicorn agente_whatsapp.app:app --reload --port 8000
```

Sem Evolution no ar dá para testar o webhook com o simulador (a resposta falha no envio e
aparece só no log):

```bash
uv run python scripts/simular_mensagem.py "qual o km do caminhao ABC1D23?"
```

## Rodar com Docker (Evolution + agente)

```bash
cd src/agente-whatsapp
cp .env.example .env          # EVOLUTION_API_KEY é obrigatória (invente uma longa)
docker compose up -d --build
docker compose exec agente python scripts/configurar_evolution.py
```

Sobe a Evolution `v2.3.8` em `http://localhost:8080` (manager em `/manager`), o Postgres e o
Redis dela (só na rede interna) e o agente em `http://localhost:8000`. As portas no host não
conflitam com `infra/docker-compose.yml`.

## Parear o WhatsApp

`scripts/configurar_evolution.py` cria a instância `EVOLUTION_INSTANCE`, mostra como conectar
e configura o webhook:

- QR: salvo em `qrcode.png` (ou o texto do QR). No celular: WhatsApp › Aparelhos conectados ›
  Conectar um aparelho. Também dá para ler o QR no manager (`/manager`).
- Código: `--numero 5566999990000` devolve um código de pareamento para "Conectar com número".
- Webhook: `http://agente:8000/webhook/evolution` (mude com `--webhook-url`, por exemplo
  `http://host.docker.internal:8000/webhook/evolution` se o agente roda fora do Docker), evento
  `MESSAGES_UPSERT`, `byEvents=false`, `base64=false` e o header `x-webhook-token` quando
  `WEBHOOK_TOKEN` está definido.

Use um chip de teste: a Evolution usa o WhatsApp Web (Baileys), não a API oficial da Meta.

## Variáveis (`.env`)

| Variável                                                 | Uso                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| `EVOLUTION_API_URL`                                      | URL da Evolution (no compose o agente usa `http://evolution:8080`) |
| `EVOLUTION_API_KEY`                                      | chave global da Evolution (header `apikey`)                        |
| `EVOLUTION_INSTANCE`                                     | nome da instância (padrão `frota`)                                 |
| `WEBHOOK_TOKEN`                                          | se definido, o webhook exige `x-webhook-token` ou `?token=`        |
| `AGENTE_AMBIENTE`                                        | `teste` (padrão): só responde aos números de teste; `producao`     |
| `NUMEROS_PERMITIDOS`                                     | números de teste extras; em `producao`, allowlist opcional         |
| `MOCK_TELEFONES`                                         | `telefone=pessoa_id`: seu número real fala como pessoa do mock     |
| `OPENROUTER_*`, `BACKEND_*`                              | usados pelo agente                                                 |
| `CHECKPOINT_DB_URL`                                      | Postgres da memória da conversa; vazio = só em memória             |
| `EVOLUTION_PORT`, `AGENTE_PORT`, `EVOLUTION_DB_PASSWORD` | só no `docker-compose.yml`                                         |
| `AGENTE_DB_PASSWORD`                                     | senha do `agente-db` no `docker-compose.yml`                       |

## Memória da conversa (Postgres)

O agente guarda o histórico de cada número (`thread_id` = telefone) e o registro que espera
o "sim" da pessoa num checkpointer do LangGraph (`AsyncPostgresSaver`). Com
`CHECKPOINT_DB_URL` preenchida, isso fica no Postgres e sobrevive a reinícios; as tabelas
`checkpoint*` são criadas sozinhas na primeira conexão. No `docker compose` desta pasta o
serviço `agente-db` já vem ligado. Sem a variável, tudo fica em memória (bom para testes).

Use um banco só para isso (não o do app em `infra/`). No Windows, o psycopg assíncrono
precisa do `SelectorEventLoop`: a CLI já ajusta; para o webhook, prefira o Docker.

## Endpoints

- `POST /webhook/evolution` (e `/webhook/evolution/{evento}` para `byEvents=true`): responde
  `{"aceitas": n, "ignoradas": m}` na hora e processa em background. `401` com token errado.
- `GET /saude`: `{"status": "ok"}`.

## Regras do webhook

- Ignora `fromMe`, grupos (`@g.us`), status/broadcast, canais e eventos que não são
  `messages.upsert`. Trata texto, legenda de imagem/documento, áudio, vídeo e localização.
- Endereçamento `@lid`: usa `remoteJidAlt`/`senderPn`; sem eles a mensagem é ignorada.
- Números: com `AGENTE_AMBIENTE=teste` (padrão) só os números de teste recebem resposta
  (`NUMEROS_PERMITIDOS` + `MOCK_TELEFONES` + telefones fictícios do mock); os outros são
  ignorados em silêncio. Em `producao` responde a todos. Aceita com ou sem o nono dígito.
- Dedupe por `id_mensagem` (memória, TTL de 10 min).
- Erro na mídia, no agente ou no envio: loga só id, etapa e tipo do erro e manda uma desculpa.

## Testes

```bash
uv run ruff check . && uv run ruff format --check .
uv run pytest          # sem rede: respx para a Evolution, TestClient e responder falso
# testes da memória com Postgres real (o CI sobe um Postgres de serviço):
CHECKPOINT_DB_URL_TESTE=postgresql://agente:agente@localhost:5432/agente uv run pytest
```

## Limites e próximos passos

- Dedupe e fila em memória: com mais de uma réplica, troque por Redis.
- Mensagens com foto vão para o checkpoint com a imagem em base64; se o banco crescer demais,
  guarde só o hash e o link do S3.
- Sem retry no envio; a Evolution não reenvia o webhook se o agente estiver fora.
- Áudio chega em base64 para o agente; transcrição fica com ele.
- Respostas só em texto (sem botões, listas ou envio de mídia).
- Baileys pode ser bloqueado pelo WhatsApp: para produção, avaliar a API oficial (Cloud API).
