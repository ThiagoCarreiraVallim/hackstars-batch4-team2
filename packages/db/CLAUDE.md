# packages/db · Postgres + Drizzle

- Schema em `src/schema.ts`. Não importe outros pacotes nele: o drizzle-kit carrega o arquivo
  isolado. camelCase no TypeScript vira snake_case no banco (`casing: 'snake_case'`).
- Fluxo: editar `schema.ts` → `pnpm db:generate` → revisar o SQL novo em `drizzle/` →
  versionar o SQL e `drizzle/meta/` → `pnpm db:migrate` (precisa de `pnpm infra:up`).
- Migração versionada não se edita; crie outra. SQL custom (trigger, função, backfill):
  `pnpm --filter @frota/db exec drizzle-kit generate --custom --name=<nome>`.
- Se o drizzle-kit perguntar sobre renomear coluna ou tabela, a pergunta é interativa: peça
  para a pessoa rodar o comando no terminal dela.
- Enums espelham `packages/domain/src/schemas.ts`; enum novo ganha uma linha em
  `src/schema.test.ts`.
- `audit_log` é append-only (migração 0001): só INSERT, com `atorId` (`sub` do Logto ou
  `sistema`), `acao` no formato `entidade.verbo`, `entidade`, `entidadeId`, `origem`, `dados`.
- Tabela preenchida pelo seed tem coluna `simulado`. O seed é determinístico e idempotente
  (`src/seed.ts`, semente e data de referência fixas).
- `DATABASE_URL` em `packages/db/.env` (modelo: `.env.example`).

Skill: `schema-banco`.
