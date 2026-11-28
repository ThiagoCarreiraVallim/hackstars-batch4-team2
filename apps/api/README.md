# apps/api · API REST (NestJS 11)

API da frota em NestJS + Drizzle ([ADR 0005](../../docs/adr/0005-backend-nestjs.md)). JSON em
snake_case, Swagger em `/docs`. Convenções para quem mexe no código: [CLAUDE.md](./CLAUDE.md).

## Rodar

Na raiz do repositório, depois de `pnpm install`:

```bash
pnpm infra:up                      # Postgres e Logto
cp apps/api/.env.example apps/api/.env   # preencha API_SERVICE_TOKEN (e o M2M, se tiver)
pnpm db:migrate && pnpm db:seed
pnpm api:dev                       # http://localhost:4000 (reinicia ao salvar)
```

Confira: `curl http://localhost:4000/saude`. A documentação interativa fica em
<http://localhost:4000/docs>. `pnpm dev` na raiz sobe a API junto com o web.

## Usando com o web

Em `apps/web/.env.local`, `API_URL=http://localhost:4000` (o servidor do Next chama a API; o
token nunca vai ao navegador).

- **Logado no Logto de verdade:** o web envia o access token do usuário. `/usuarios` exige o
  escopo `usuarios:gerir` (perfil `admin_ti`).
- **Sessão simulada do web (sem Logto):** não há token. Ligue `AUTH_DISABLED=1` na API (só
  vale fora de produção).

## Gestão de usuários (`/usuarios`)

Os usuários vivem no Logto; a API usa a Management API pelo app M2M `bootstrap-frota`
(`LOGTO_M2M_APP_ID`/`LOGTO_M2M_APP_SECRET`, os mesmos de `infra/.env`; criação em
[infra/logto/README.md](../../infra/logto/README.md), passo 1).

| Rota                                       | O que faz                                                       |
| ------------------------------------------ | --------------------------------------------------------------- |
| `GET /usuarios?busca=&pagina=&por_pagina=` | Lista usuários do Logto com os papéis (`{ itens, total }`).     |
| `POST /usuarios`                           | Cria usuário (`username`, `nome`, `senha`, `papeis`, `email?`). |
| `GET /usuarios/:id`                        | Detalhe (id do Logto).                                          |
| `PATCH /usuarios/:id`                      | Altera nome, e-mail, senha, suspensão ou papéis.                |
| `DELETE /usuarios/:id`                     | Exclui do Logto (204).                                          |

Ninguém suspende, exclui ou tira de si mesmo o acesso à gestão de usuários (409). Toda
alteração vai para o `audit_log` (`usuario.criado|atualizado|excluido`, nunca com senha).

Exemplo, com `AUTH_DISABLED=1`:

```bash
curl -X POST http://localhost:4000/usuarios -H 'content-type: application/json' \
  -d '{"username":"maria","nome":"Maria","senha":"senha-forte-1","papeis":["gestao_frota"]}'
```

## Problemas comuns

- **A API não sobe:** alguma variável do `.env` falta ou é inválida; a mensagem diz qual.
- **503 em `/usuarios`:** faltam `LOGTO_M2M_APP_ID`/`LOGTO_M2M_APP_SECRET`, ou um papel não
  existe no Logto (rode `pnpm logto:bootstrap`).
- **502 em `/usuarios`:** Logto fora do ar (`pnpm infra:up`) ou credenciais M2M erradas.
- **401 vindo do web:** a API não recebeu token. Entre pelo Logto ou ligue `AUTH_DISABLED=1`.
- **403 em `/usuarios`:** o perfil não tem `usuarios:gerir`. Depois de mudar papéis no Logto,
  saia e entre de novo.
