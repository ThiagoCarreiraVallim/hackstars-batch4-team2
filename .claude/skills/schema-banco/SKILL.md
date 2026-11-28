---
name: schema-banco
description: Cria ou altera tabela, coluna, índice ou enum do Postgres em packages/db (Drizzle), gera e revisa a migração SQL, mantém a paridade de enums com packages/domain, grava auditoria no audit_log append-only e ajusta o seed simulado. Use para qualquer mudança de banco ou migração.
---

# Mudança de banco (Drizzle)

## Passo a passo

1. **Enum:** primeiro no domínio (`packages/domain/src/schemas.ts`, `as const`), depois
   `pgEnum` com os mesmos valores em `packages/db/src/schema.ts` e uma linha nova no `it.each`
   de `src/schema.test.ts`.
2. **Tabela ou coluna** em `src/schema.ts`, no padrão do arquivo:

```ts
export const abastecimentos = pgTable(
  'abastecimentos',
  {
    id: uuid().primaryKey().defaultRandom(),
    veiculoId: uuid()
      .notNull()
      .references(() => veiculos.id),
    litros: numeric({ precision: 10, scale: 2 }).notNull(),
    simulado, // se o seed preenche esta tabela
    ...timestamps,
  },
  (t) => [index('abastecimentos_veiculo_idx').on(t.veiculoId)],
);
```

- Nome da tabela em pt-BR sem acento, no plural; colunas em camelCase (viram snake_case).
- Não importe outros pacotes no `schema.ts`.
- Dado pessoal (CPF, CNH): comentário `LGPD` na coluna; a tela mostra mascarado.
- Evidência: guarde a chave do objeto no S3 + `sha256` (R5), nunca o arquivo.

3. `pnpm db:generate` e abra o SQL novo em `drizzle/`. Confira: nenhum `DROP` inesperado;
   coluna `NOT NULL` em tabela com dados precisa de default ou backfill. Se o drizzle-kit
   perguntar sobre rename (interativo), peça para a pessoa rodar no terminal dela.
4. SQL custom (trigger, função, backfill):
   `pnpm --filter @frota/db exec drizzle-kit generate --custom --name=<nome>`.
5. `pnpm infra:up && pnpm db:migrate`. Seed: `pnpm db:seed` (determinístico e idempotente;
   tudo com `simulado: true`).
6. `pnpm --filter @frota/db test && pnpm typecheck`.
7. Versione o SQL **e** `drizzle/meta/`. Commit `feat(db): ...` ou com o ID da feature.

## Regras

- Nomes em inglês: app, pacote e pasta nova (`apps/agent`, `packages/integrations`); kebab-case no monorepo, snake_case em pacote Python. Funções, textos de tela e regras de negócio seguem em pt-BR. Tabelas e colunas seguem o padrão do `schema.ts`.
- Migração versionada não se edita: crie outra.
- `audit_log` só recebe INSERT (triggers bloqueiam UPDATE, DELETE e TRUNCATE):

```ts
await db.insert(auditLog).values({
  atorId: usuario.sub, // ou 'sistema' / 'seed'
  acao: 'veiculo.atualizado', // entidade.verbo
  entidade: 'veiculo',
  entidadeId: veiculo.id,
  origem: 'web', // 'web' | 'api' | 'importacao' | 'sistema' | 'seed'
  dados: { antes, depois }, // sem CPF/CNH em claro
});
```
