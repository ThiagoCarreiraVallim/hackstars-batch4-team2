# apps/api · API (Express + Prisma)

API HTTP simples em `routes → controllers → services → repositories`. Decisão em
[ADR 0005](../../docs/adr/0005-api-express-prisma.md) (proposto).

## Rodar

Na raiz do repositório, depois de `pnpm install`:

```bash
pnpm infra:up                      # Postgres e Logto
cp apps/api/.env.example apps/api/.env
pnpm --filter @frota/api dev       # http://localhost:3333 (reinicia ao salvar)
```

Confira: `curl http://localhost:3333/health` deve responder `{"status":"ok"}`.
`pnpm dev` na raiz também sobe a API junto com o web (Turborepo roda o `dev` de cada app).

## Variáveis (`apps/api/.env`)

| Variável                                    | Para quê                                                                          |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`                              | Postgres (`/veiculos` e `audit_log`). O padrão do `.env.example` serve no docker. |
| `PORT`                                      | Porta da API (padrão 3333).                                                       |
| `LOGTO_ENDPOINT`                            | URL do Logto (padrão `http://localhost:3001`).                                    |
| `LOGTO_API_RESOURCE`                        | Audience dos tokens; igual ao de `apps/web/.env.local`.                           |
| `LOGTO_M2M_APP_ID` / `LOGTO_M2M_APP_SECRET` | App M2M do Logto. Mesmos valores de `infra/.env`. Sem eles `/usuarios` dá 503.    |
| `AUTH_DISABLED`                             | `1` dispensa o token (só dev, ignorado em produção). Veja abaixo.                 |
| `AGENTE_URL`                                | Agente de WhatsApp (`apps/agent`), padrão `http://localhost:8000`.                |
| `AGENTE_LEMBRETE_TOKEN`                     | Igual ao `LEMBRETE_TOKEN` do agente. Sem ele o lembrete do checklist falha.       |

O app M2M se cria uma vez por máquina: [infra/logto/README.md](../../infra/logto/README.md), passo 1.

## Usando com o web

Em `apps/web/.env.local`, `API_URL=http://localhost:3333`.

- **Logado no Logto de verdade:** o web envia o token do usuário e a API exige o escopo
  `usuarios:gerir` (perfil `admin_ti`).
- **Sessão simulada do web (sem Logto):** não há token. Ligue `AUTH_DISABLED=1` na API.

## Rotas

| Rota                                      | O que faz                                                       |
| ----------------------------------------- | --------------------------------------------------------------- |
| `GET /health`                             | Checagem de vida.                                               |
| `GET /veiculos`, `GET /veiculos/:id`      | Veículos (sem autenticação ainda).                              |
| `GET /usuarios?busca=&pagina=&porPagina=` | Lista usuários do Logto com perfis.                             |
| `POST /usuarios`                          | Cria usuário (`username`, `nome`, `senha`, `papeis`, `email?`). |
| `GET/PATCH/DELETE /usuarios/:id`          | Lê, edita (nome, e-mail, senha, suspensão, perfis) ou exclui.   |

Exemplo, com `AUTH_DISABLED=1`:

```bash
curl -X POST http://localhost:3333/usuarios -H 'content-type: application/json' \
  -d '{"username":"maria","nome":"Maria","senha":"senha-forte-1","papeis":["gestao_frota"]}'
```

## Outros comandos

```bash
pnpm --filter @frota/api test            # testes
pnpm --filter @frota/api typecheck
pnpm --filter @frota/api prisma:pull     # atualiza prisma/schema.prisma após migração do Drizzle
```

Nunca rode `prisma migrate` nem `prisma db push`: o schema é do Drizzle (`packages/db`).

## Lembrete diário do checklist semanal

```bash
pnpm lembretes:checklist     # na raiz (ou pnpm --filter @frota/api lembretes:checklist)
```

`LembreteChecklistService` lista quem não enviou o checklist da semana (segunda 00:00 em
Cuiabá), chama `POST /lembretes/checklist` do agente, que redige com a LLM e manda pelo
WhatsApp, e grava `checklist.lembrete_disparado` no `audit_log` (só contagens). Sai com
código 1 em erro. Precisa do agente no ar com `LEMBRETE_TOKEN` e do Postgres (auditoria).

- **Dados simulados:** `ChecklistPendenteRepository` devolve João e Maria do mock do agente.
  O checklist semanal ainda não existe no banco (`TODO(F03)` no repositório).
- **Agendamento:** fora do processo da API, uma vez por dia. Exemplo de crontab (08:00 em
  Cuiabá = 12:00 UTC): `0 12 * * * cd /app && pnpm lembretes:checklist`. Na AWS, uma regra
  do EventBridge rodando a mesma tarefa.
- O agente manda no máximo um lembrete por número por dia: rodar de novo no mesmo dia
  devolve os números como `ignorados`.

## Problemas comuns

- **503 em `/usuarios`:** faltam `LOGTO_M2M_APP_ID`/`LOGTO_M2M_APP_SECRET`.
- **502 em `/usuarios`:** Logto fora do ar (`pnpm infra:up`) ou credenciais M2M erradas.
- **401 vindo do web:** a API não recebeu token. Entre pelo Logto ou ligue `AUTH_DISABLED=1`.
- **Papel "não existe no Logto":** rode `pnpm logto:bootstrap`.
