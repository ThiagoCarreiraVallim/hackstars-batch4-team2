---
name: infra-local
description: Sobe, para ou diagnostica a infra local do repo (docker compose com Postgres, Logto e mock do Prime), resolve conflito de portas no Windows, aplica migrações e seed e configura o Logto na primeira vez. Use quando algo local não conecta, uma porta está ocupada ou alguém está começando no projeto.
---

# Infra local

> Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR. Vale para serviço novo no compose e pasta em `infra/`.

## Do zero

```bash
cp -n infra/.env.example infra/.env               # -n não sobrescreve
cp -n packages/db/.env.example packages/db/.env
pnpm infra:up
docker compose -f infra/docker-compose.yml ps     # espere "healthy" (o Logto leva ~40 s)
pnpm db:migrate && pnpm db:seed
pnpm dev                                          # http://localhost:3000
```

Logto na primeira vez (passo manual no console): `infra/logto/README.md`, depois
`pnpm logto:bootstrap`.

Não leia os `.env` reais (bloqueado para agentes). Diga à pessoa qual variável mudar.

## Diagnóstico

| Sintoma                | O que olhar                                                            |
| ---------------------- | ---------------------------------------------------------------------- |
| `docker` não responde  | Docker Desktop aberto? `docker info`                                   |
| serviço `unhealthy`    | `docker compose -f infra/docker-compose.yml logs --tail=100 <serviço>` |
| `ECONNREFUSED` na 5432 | postgres `healthy` no `ps`? `DATABASE_URL` com a porta certa?          |
| porta ocupada          | seção abaixo                                                           |
| login no app falha     | `LOGTO_*` em `apps/web/.env.local`; redirect `/callback` no Logto      |

## Porta ocupada (Windows, Git Bash)

```bash
netstat -ano | findstr :5432                        # PID na última coluna
powershell -NoProfile -c "Get-Process -Id <PID>"    # quem é (ex.: Postgres do Windows)
```

Não mate processo de outra pessoa ou serviço sem perguntar. Prefira trocar a porta:

1. Em `infra/.env`: `POSTGRES_PORT=5433` (ou `LOGTO_PORT`, `LOGTO_ADMIN_PORT`,
   `PRIME_MOCK_PORT`).
2. Atualize quem consome: `DATABASE_URL` em `packages/db/.env`; `LOGTO_ENDPOINT` em
   `infra/.env` e `apps/web/.env.local`; `PRIME_API_URL` em `apps/web/.env.local`.
3. `pnpm infra:down && pnpm infra:up` e reinicie o `pnpm dev`.

## Parar e limpar

- `pnpm infra:down`: para tudo e mantém os dados.
- `docker compose -f infra/docker-compose.yml down -v`: **apaga** os bancos e o Logto já
  configurado. Só com pedido explícito.
