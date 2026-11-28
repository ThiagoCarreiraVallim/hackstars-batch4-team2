# ADR 0005 · Backend em NestJS (`apps/api`)

- **Status:** Aceito
- **Data:** 2026-11-28
- **Substitui:** [ADR 0002](./0002-backend-pendente.md)

## Contexto

O ADR 0002 deixou o backend em aberto. O agente de WhatsApp (`apps/agent`) já fala com um
backend REST por rotas assumidas (`apps/agent/agent/backend/http.py`), a web precisa sair dos
mocks e outras pessoas vão construir módulos em paralelo. O dono do produto decidiu em 28/11.

## Decisão

- **NestJS 11** em `apps/api` (pacote `@frota/api`), TypeScript, porta **4000**.
- **Banco:** o Postgres do `infra/docker-compose.yml`, via Drizzle de `@frota/db`. Nenhum
  outro ORM. Mudança de tabela segue a skill `schema-banco`.
- **Auth:** guard global que valida o access token do Logto (`createLogtoTokenVerifier` de
  `@frota/auth`) e faz upsert JIT em `usuarios`. O agente e o MCP usam o `API_SERVICE_TOKEN`
  no mesmo header `Authorization: Bearer`. `POST /auth/sincronizar` importa os usuários pela
  Management API quando há app M2M. **Sem permissão por papel por enquanto** (só "está
  autenticado"); o ponto de entrada do RBAC é o `AuthGuard` (TODO com `can()`).
- **Validação (R7):** zod em toda entrada (`ZodPipe`), com os schemas de `@frota/domain`
  onde existem. O Swagger (`/docs`) sai dos mesmos schemas.
- **JSON em snake_case** na entrada e na saída (contrato do agente). O código, o Drizzle e o
  domínio continuam em camelCase; a conversão fica só na borda.
- **Build:** `tsup` com SWC (metadados de decorator), empacotando os pacotes `@frota/*` que
  exportam TypeScript sem build. Testes com Vitest + `unplugin-swc`.
- **Padrão de módulo:** `veiculos` (controller fino, service, repositório abstrato com
  implementação Drizzle e um falso para teste, DTOs zod em `*.schema.ts`).

## Consequências

- Mais um serviço para subir (`pnpm api:dev` ou o perfil `api` do docker compose).
- NestJS traz boilerplate; o módulo `veiculos` serve de molde para reduzir esse custo.
- A web passa a consumir JSON em snake_case (mapeie na camada `src/lib/` do app).
- O agente precisa aceitar o contrato `locacao_americas` (enum de contrato novo).
- Jobs periódicos (F04) e PDF (F05) ficam para módulos próprios dentro da API.
