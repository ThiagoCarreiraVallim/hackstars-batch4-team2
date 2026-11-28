# Frota · HackaLucas (Amazônia Máquinas)

> Uma frota, uma visão, decisões no tempo certo.

MVP de gestão de frota para ~130 veículos em 20 filiais de Mato Grosso, próprios e locados
(Localiza, Transamérica): ficha 360° por veículo, checklist digital offline, integração com o
Prime (abastecimento) e importação CSV dos rastreadores Mobi7/SigaSul. Plano completo, IDs das
funcionalidades (F01…F13) e requisitos (R1…R10): [docs/PLANNING.md](docs/PLANNING.md).

## Início rápido

Pré-requisitos: Node 22 (`.nvmrc`), Docker, Git Bash no Windows.

```bash
corepack enable                      # ativa o pnpm fixado em package.json
pnpm install                         # instala e liga os hooks do Husky
pnpm infra:up                        # Postgres, Logto e mock do Prime
pnpm db:migrate && pnpm db:seed      # schema + 20 filiais / 130 veículos simulados
pnpm dev                             # web em http://localhost:3000 e API em http://localhost:4000
```

Login com Logto (primeira vez, ~5 min): crie o app M2M no console e rode
`pnpm logto:bootstrap`. Passo a passo em [infra/logto/README.md](infra/logto/README.md).
A API (`apps/api`, NestJS) precisa de um `.env` próprio: veja [apps/api/README.md](apps/api/README.md).

## Scripts

| Comando                | O que faz                                                    |
| ---------------------- | ------------------------------------------------------------ |
| `pnpm dev`             | Next.js em modo dev                                          |
| `pnpm lint`            | ESLint em todo o repo (zero warnings)                        |
| `pnpm typecheck`       | `tsc` em todos os pacotes                                    |
| `pnpm test`            | Vitest; domain, integrations e auth exigem 80 % de cobertura |
| `pnpm build`           | build de produção do app web                                 |
| `pnpm format`          | Prettier em tudo                                             |
| `pnpm infra:up / down` | sobe / para o docker-compose de `infra/`                     |
| `pnpm db:generate`     | gera migração a partir de `packages/db/src/schema.ts`        |
| `pnpm db:migrate`      | aplica as migrações no Postgres                              |
| `pnpm db:seed`         | insere os dados simulados (idempotente)                      |
| `pnpm logto:bootstrap` | cria recurso de API, 7 papéis e o app web no Logto           |

## Estrutura

```
apps/web               Next.js 16: gestão (desktop) + /campo (PWA dos condutores) + login Logto
apps/api               API REST NestJS 11 + Drizzle (veículos, usuários via Logto), Swagger em /docs
packages/domain        entidades, schemas zod e regras puras (F04, F06, LGPD)
packages/db            Drizzle: schema, migrações, audit_log append-only, seed
packages/integrations  Prime (HTTP + mock em memória) e importador CSV Mobi7/SigaSul
packages/auth          papéis/escopos, can(user, action), verificação de JWT do Logto
packages/ui            componentes React e tema Tailwind da marca
packages/config        tsconfig, ESLint, Prettier, Vitest e o guarda de testes do pre-commit
infra/                 docker-compose, mock do Prime, bootstrap do Logto
infra/terraform        AWS (sa-east-1): bucket de evidências, IAM do app, RDS, rede mínima
docs/                  planejamento, ADRs, arquitetura, demo, LGPD
.claude/, .kiro/       skills, subagentes, permissões e steering dos agentes de IA
```

O backend é NestJS em `apps/api` ([ADR 0005](docs/adr/0005-backend-nestjs.md)); a regra de
negócio fica nos pacotes, sem depender de framework.

## Documentação

- [PLANNING.md](docs/PLANNING.md): escopo, funcionalidades, perfis, cronograma
- [ARCHITECTURE.md](docs/ARCHITECTURE.md): visão dos pacotes e fluxos
- ADRs: [0001 monorepo e stack](docs/adr/0001-monorepo-e-stack.md) ·
  [0002 backend (substituído)](docs/adr/0002-backend-pendente.md) ·
  [0003 Logto](docs/adr/0003-logto-auth.md) ·
  [0004 Terraform na AWS](docs/adr/0004-infra-terraform-aws.md) ·
  [0005 backend NestJS](docs/adr/0005-backend-nestjs.md) ·
  [0007 Express + Prisma (substituído)](docs/adr/0007-api-express-prisma.md)
- [DEMO.md](docs/DEMO.md): roteiro da demo e Antes × Depois
- [LGPD.md](docs/LGPD.md): checklist de dados pessoais
- [CONTRIBUTING.md](CONTRIBUTING.md): branches, commits, PRs e a regra de testes
- [AGENTES.md](docs/AGENTES.md): Claude Code e Kiro (contexto, skills, subagentes, permissões)
- [infra/terraform](infra/terraform/README.md): nuvem AWS, custos e como o app usa os outputs

## Pendências conhecidas

- PWA offline (service worker, ícones) entra com F03.
- Bucket S3 de desenvolvimento: definido em `infra/terraform`; falta uma pessoa do time
  aplicar e distribuir as credenciais (variáveis `S3_*` em `apps/web/.env.example`).
- API real do Prime: aguardando documentação; o mock segue o contrato de
  `packages/integrations/src/prime/prime.schema.ts`.
