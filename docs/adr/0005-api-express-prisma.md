# ADR 0005 · API simples com Express e Prisma (somente leitura)

- **Status:** Proposto (Proposed): aguarda aceite do time; não substitui o ADR 0002
- **Data:** 2026-11-28

## Contexto

O time pediu um servidor Node simples em `apps/api`, em camadas controllers, services e
repositories, com Prisma no Postgres e sem integrações complexas. O ADR 0002 segue em aberto.

## Decisão proposta

- `apps/api` com Express 5 e TypeScript, injeção de dependência pelo construtor das classes (sem framework de DI).
- Prisma só **lê** o banco, com uma exceção: `INSERT` em `audit_log` (append-only) para auditar a gestão de usuários. Schema e migrações continuam no Drizzle (`packages/db`); o
  `schema.prisma` é atualizado com `prisma db pull`. Proibido `prisma migrate` e `db push`.
- Validação de entrada com zod (R7).
- **Usuários e permissões** (`/usuarios`): CRUD sobre a Management API do Logto (app M2M
  `bootstrap-frota`, credenciais só no servidor). Os usuários vivem no Logto, não no Postgres.
  As rotas exigem access token do Logto com o escopo `usuarios:gerir` (`createLogtoTokenVerifier`
  e `can` de `@frota/auth`). `AUTH_DISABLED=1` dispensa o token só fora de produção.
- O Next chama a API pelo servidor (Server Actions e Server Components) com o token do usuário.
- As demais rotas (`/veiculos`) continuam sem autenticação por enquanto.

## Consequências

- Dois mapeamentos do mesmo schema (Drizzle e Prisma) a manter em sincronia.
- Falha ao gravar o `audit_log` é registrada no log do servidor e não desfaz a alteração já feita
  no Logto.
- Autenticação e escrita nas rotas de veículos precisam ser definidas antes de expô-las.
- Se o time aceitar, atualizar o ADR 0002 e o `AGENTS.md` (linha "Backend: não decidido").
