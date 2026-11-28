# ADR 0007 · API simples com Express e Prisma (somente leitura)

- **Status:** Substituído pelo [ADR 0005 (NestJS)](./0005-backend-nestjs.md)
- **Data:** 2026-11-28

> **Nota:** este ADR entrou na `main` como `0005-api-express-prisma.md` ao mesmo tempo que o
> ADR 0005 do NestJS foi aceito. Foi renumerado para 0007 e não vale mais: `apps/api` é
> NestJS + Drizzle. O módulo de gestão de usuários (`/usuarios` sobre a Management API do
> Logto, escopo `usuarios:gerir`, auditoria no `audit_log`, `AUTH_DISABLED=1` fora de
> produção) foi portado para `apps/api/src/gestao-usuarios/`; o Express e o Prisma saíram.
> O texto abaixo é o original.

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
