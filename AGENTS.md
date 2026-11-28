# Contexto para agentes de IA

> Fonte única do contexto geral. O Kiro e outras ferramentas leem este arquivo direto; o
> Claude Code lê pelo `@AGENTS.md` do `CLAUDE.md`. Cada área tem um `CLAUDE.md` próprio
> (tabela abaixo). Skills, subagentes e permissões: `docs/AGENTES.md`.

Monorepo do MVP de gestão de frota (HackaLucas · Amazônia Máquinas), prazo de 48 h.
Fonte da verdade do escopo: `docs/PLANNING.md` (funcionalidades F01…F13, requisitos R1…R10,
perfis em §5).

## Comandos

```bash
pnpm install          # Node 22, pnpm via corepack; liga os hooks do Husky
pnpm lint             # ESLint, zero warnings
pnpm typecheck
pnpm test             # Vitest; domain/integrations/auth exigem 80 % de cobertura
pnpm build
pnpm --filter @frota/domain test    # um pacote só
pnpm api:dev                         # API em http://localhost:4000 (Swagger em /docs)
pnpm agents:sync      # depois de mexer em CLAUDE.md, skill ou subagente
```

No Windows, use Git Bash: os hooks do Husky rodam em `sh`.

## Onde fica cada coisa

| Pasta                   | O quê                                                                | Leia antes                        |
| ----------------------- | -------------------------------------------------------------------- | --------------------------------- |
| `packages/domain`       | regras de negócio puras (sem I/O, sem framework) + schemas zod       | `packages/domain/CLAUDE.md`       |
| `packages/integrations` | Prime (`PrimeClient`, HTTP e mock) e importadores CSV                | `packages/integrations/CLAUDE.md` |
| `packages/db`           | schema Drizzle (`src/schema.ts`), migrações em `drizzle/`, seed      | `packages/db/CLAUDE.md`           |
| `packages/auth`         | papéis, escopos, `can()`, verificação de JWT do Logto                | `packages/auth/CLAUDE.md`         |
| `packages/ui`           | componentes React e tokens da marca (Tailwind)                       | `apps/web/CLAUDE.md`              |
| `apps/web`              | Next.js 16 App Router; `/campo` é o PWA dos condutores               | `apps/web/CLAUDE.md`              |
| `infra`                 | docker-compose local, mock do Prime, Logto, Terraform (AWS)          | `infra/CLAUDE.md`                 |
| `apps/agent`            | agente de WhatsApp em Python (Evolution API, FastAPI, LangGraph)     | `apps/agent/CLAUDE.md`            |
| `apps/api`              | API REST NestJS 11 (porta 4000, Swagger em `/docs`, JSON snake_case) | `apps/api/CLAUDE.md`              |

Backend: NestJS em `apps/api` (docs/adr/0005), Postgres via `@frota/db`, auth pelo Logto.

## Regras

- Todo `.ts/.tsx` novo em `src/` precisa de teste `*.test.ts(x)`; o pre-commit bloqueia.
  Exceções: CONTRIBUTING.md › Testes. Nunca use `--no-verify`.
- Commits: `tipo(escopo): assunto` com escopo `F01`…`F13`, `repo`, `infra`, `docs`, `auth`,
  `db` ou `web`. Assunto em pt-BR, minúsculo, sem ponto final.
- Nomes de app, pacote e pasta nova em inglês, kebab-case (`apps/agent`, `apps/web`,
  `packages/integrations`); pacote Python em snake_case. Código de negócio segue em pt-BR
  (abaixo). Pastas antigas em pt-BR (ex. `src/regras/`) ficam como estão.
- Docs e textos de tela em pt-BR. Negócio em pt-BR sem acento; termos técnicos em inglês.
- Pacotes internos exportam TypeScript direto (`exports: ./src/index.ts`), sem build.
- Mudou o schema do banco: `pnpm db:generate`, revise o SQL e versione a migração.
- Enums do banco espelham `packages/domain/src/schemas.ts` (há teste de paridade).
- LGPD: CPF/CNH mascarados por padrão; ver sem máscara exige o escopo `dados_pessoais:ler`.
- Auditoria: `audit_log` é append-only (triggers no banco); registre alterações relevantes.
- Validar com zod tudo que vem de API ou arquivo antes de gravar (R7).
- Nunca versione `.env*` reais; novas variáveis vão no `.env.example`. Agentes não leem os
  `.env` reais: peça o valor à pessoa.
- Dados do seed são simulados (`simulado = true`).
- Nuvem (AWS, `infra/terraform`): agentes rodam só `fmt`, `validate` e `plan`; `apply` e
  `destroy` ficam com uma pessoa.
