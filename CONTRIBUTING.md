# Como contribuir

## Branches

Uma branch por tarefa, a partir de `main`, com o ID da funcionalidade:

```
feat/F03-checklist      fix/F04-liberacao-prime      chore/infra-logto      docs/demo
```

## Commits (Conventional Commits, validado pelo commitlint)

```
feat(F03): fotos guiadas no checklist
fix(F04): não liberar bloqueio manual no Prime
chore(repo): atualizar dependências
```

- Tipos: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `ci`, `build`, `style`, `revert`.
- Escopos aceitos: `F01`…`F17`, `M0`, `repo`, `infra`, `docs`, `auth`, `db`, `web`, `api`, `agente`.
- Assunto em pt-BR, minúsculo, sem ponto final.

## Pull requests

1. Abra o PR cedo (draft) contra `main`, título no mesmo formato do commit.
2. Preencha o template; a CI roda install → lint → typecheck → test → build.
3. Uma aprovação de outra pessoa do time e CI verde → squash merge.
4. Apague a branch depois do merge.

## Testes (obrigatório)

O hook `pre-commit` roda, nesta ordem, e **bloqueia o commit** se algo falhar:

1. **Guarda de testes** (`packages/config/scripts/check-tests.mjs`): todo `.ts`/`.tsx` novo ou
   alterado em `apps/*/src` ou `packages/*/src` precisa de um teste `x.test.ts(x)` ao lado
   (ou em `__tests__/`), versionado ou no mesmo commit.
2. **lint-staged**: ESLint `--fix` + Prettier nos arquivos staged.
3. **typecheck + testes** dos pacotes afetados e dos que dependem deles
   (`turbo run typecheck test --filter=...[HEAD]`).

Exceções da guarda (lista em `check-tests-lib.mjs › ALLOWLIST`):

| Arquivo                                                                                                | Motivo                                 |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `index.ts(x)`                                                                                          | barrel que só reexporta                |
| `*.d.ts`                                                                                               | declaração de tipos                    |
| `*.config.ts`                                                                                          | configuração                           |
| `page`, `layout`, `route`, `loading`, `error`, `not-found`, `template`, `default`, `manifest`… do Next | cobertos por build/E2E                 |
| `schema.ts`, `schemas.ts`, `schema(s)/**`, `*.schema.ts`                                               | schema declarativo (zod/Drizzle)       |
| `*.cli.ts`                                                                                             | entrypoint de CLI: só lê env e faz I/O |
| `__fixtures__/`, `__mocks__/`                                                                          | dados de teste                         |
| `packages/ui/src/components/ui/**`                                                                     | código gerado pelo CLI do shadcn/ui    |

Componentes próprios do `packages/ui` (`KpiCard`, `ChartCard`, `FiltroBar`, gráficos) e a casca
do web (`AppSidebar`, `SiteHeader`) **têm** teste. Mexeu num arquivo gerado do shadcn? Prefira
embrulhar num componente próprio, com teste.

Regra prática: lógica fora dessas exceções. Se um `page.tsx` cresceu, extraia a lógica para
`src/lib/` e teste lá. **Nunca use `git commit --no-verify`.**

Cobertura: `domain`, `integrations` e `auth` rodam `vitest --coverage` com mínimo de 80 % de
linhas e funções; abaixo disso o teste falha no hook e na CI.

## Idioma e nomes

- Docs, textos de tela, mensagens de erro e commits: **pt-BR**.
- Vocabulário de negócio em **pt-BR sem acento**: entidades (`Veiculo`, `Filial`, `Condutor`),
  regras (`decidirBloqueioAbastecimento`, `conciliarKm`), valores de enum (`proprio`,
  `localiza`), tabelas e colunas (`veiculos.km_atual`).
- Termos técnicos em **inglês**: `client`, `schema`, `config`, `verify`, `createDb`,
  `PrimeClient`, `can`, papéis/escopos (`ROLES`, `SCOPES`).
- Arquivos em `kebab-case`; componentes React em `PascalCase` dentro do arquivo.

## Segurança

- Segredos só em `.env` / `.env.local` (ignorados pelo git). Novas variáveis entram no
  `.env.example` correspondente, sem valor real.
- CPF/CNH sempre mascarados na tela (`mascararCpf`, `mascararCnh`), ver [docs/LGPD.md](docs/LGPD.md).
- Alterações, importações e aprovações gravam em `audit_log` (R4).
- Nuvem: `terraform apply`/`destroy` só por uma pessoa, depois de revisar o `plan`
  ([infra/terraform/README.md](infra/terraform/README.md)).

## Agentes de IA

Claude Code e Kiro seguem as mesmas regras deste arquivo. Contexto, skills, subagentes e
permissões: [docs/AGENTES.md](docs/AGENTES.md). Mexeu em `AGENTS.md`, num `CLAUDE.md`, numa
skill ou num subagente: rode `pnpm agents:sync`.
