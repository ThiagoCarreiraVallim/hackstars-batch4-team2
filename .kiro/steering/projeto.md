---
inclusion: always
---

# Contexto para agentes de IA

> Mantenha este arquivo e `CLAUDE.md` com o mesmo conteúdo.

Monorepo do MVP de gestão de frota (HackaLucas · Amazônia Máquinas), prazo de 48 h.
Fonte da verdade do escopo: `docs/PLANNING.md` (funcionalidades F01…F13, requisitos R1…R10,
perfis em §5).

## Comandos

```bash
pnpm install          # Node 22, pnpm via corepack
pnpm lint             # ESLint, zero warnings
pnpm typecheck
pnpm test             # Vitest; domain/integrations/auth exigem 80 % de cobertura
pnpm build
pnpm --filter @frota/domain test    # um pacote só
```

## Onde fica cada coisa

- `packages/domain`: regras de negócio puras (sem I/O, sem framework) + schemas zod.
- `packages/integrations`: Prime (`PrimeClient`, HTTP e mock) e importadores CSV.
- `packages/db`: schema Drizzle (`src/schema.ts`), migrações em `drizzle/`, seed.
- `packages/auth`: papéis, escopos, `can()`, verificação de JWT do Logto.
- `apps/web`: Next.js 16 App Router; `/campo` é o PWA dos condutores.
- Backend: **não decidido** (docs/adr/0002). Não crie `apps/api` sem ADR aceito.

## Regras

- Todo `.ts/.tsx` novo em `src/` precisa de teste `*.test.ts(x)`; o pre-commit bloqueia.
  Exceções: CONTRIBUTING.md › Testes. Nunca use `--no-verify`.
- Commits: `tipo(escopo): assunto` com escopo `F01`…`F13`, `repo`, `infra`, `docs`, `auth`,
  `db` ou `web`.
- Docs e textos de tela em pt-BR. Negócio em pt-BR sem acento; termos técnicos em inglês.
- Pacotes internos exportam TypeScript direto (`exports: ./src/index.ts`), sem build.
- Mudou o schema do banco: `pnpm db:generate`, revise o SQL e versione a migração.
- Enums do banco espelham `packages/domain/src/schemas.ts` (há teste de paridade).
- LGPD: CPF/CNH mascarados por padrão; ver sem máscara exige o escopo `dados_pessoais:ler`.
- Auditoria: `audit_log` é append-only (triggers no banco); registre alterações relevantes.
- Validar com zod tudo que vem de API ou arquivo antes de gravar (R7).
- Nunca versione `.env*` reais; novas variáveis vão no `.env.example`.
- Dados do seed são simulados (`simulado = true`).
