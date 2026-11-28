# ADR 0001 · Monorepo e stack

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

Quatro pessoas, 48 h, front web + PWA de campo, regras de negócio que precisam sobreviver à
escolha do backend (ADR 0002). Stack definida pelo time: PostgreSQL, Next.js, Logto. Sem Supabase.

## Decisão

| Tema        | Escolha                                                           |
| ----------- | ----------------------------------------------------------------- |
| Monorepo    | pnpm workspaces + Turborepo                                       |
| Node / pnpm | Node 22 (`.nvmrc`), pnpm 10.34.9 (`packageManager`, via corepack) |
| Linguagem   | TypeScript 5.9 strict                                             |
| Front       | Next.js 16 (App Router, Turbopack), React 19, Tailwind 4          |
| Banco       | PostgreSQL 17 + Drizzle ORM + drizzle-kit                         |
| Validação   | zod 4 na borda (API e arquivos, R7)                               |
| Testes      | Vitest 3 (cobertura v8)                                           |
| Qualidade   | ESLint 9 (flat config), Prettier, Husky, lint-staged, commitlint  |
| Storage     | **bucket S3 real de desenvolvimento**, sem container              |

**Pacotes internos sem build:** cada pacote exporta `./src/index.ts`. Next (via
`transpilePackages`), Vitest e tsx consomem TypeScript direto. Um backend futuro pode fazer o
mesmo com tsx/bundler ou ganhar um passo de build quando precisar.

**Drizzle em vez de Prisma:** schema em TypeScript, SQL previsível, sem engine binária nem
codegen; migrações SQL versionadas e editáveis, o que permite os triggers do `audit_log`
append-only (R4) numa migração custom.

**Storage S3:** evidências (fotos, PDFs) vão para um bucket S3 real de desenvolvimento,
configurado por `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` e
`S3_ENDPOINT` (opcional, para trocar por um serviço compatível com S3). Não há serviço de
storage no docker-compose: a imagem `minio/minio` deixou de ser publicada no Docker Hub, e um
bucket real evita manter outro container. Integridade das fotos (R5) é garantida pelo hash
SHA-256 gravado no banco, não pelo storage.

## Versões fixadas e por quê

- **ESLint 9.39** (não 10): `eslint-config-next` ainda não suporta ESLint 10.
- **TypeScript 5.9** (não 7): `typescript-eslint` aceita TypeScript < 6.1.
- **Postgres 17** (não 18): a imagem 18 mudou o caminho do volume de dados.
- **pnpm 10**: comportamento conhecido pelo time; `minimumReleaseAge` de 24 h contra pacotes
  recém-publicados (supply chain) e scripts de instalação só para a lista em
  `pnpm-workspace.yaml`.

## Consequências

- Um `pnpm install` liga tudo, inclusive os hooks.
- Cada pessoa precisa de credenciais do bucket S3 de dev para testar upload.
- Atualizar ESLint/TypeScript de major exige checar `eslint-config-next` e `typescript-eslint`.
