# apps/api · API REST (NestJS 11)

Decisão e motivos: `docs/adr/0005-backend-nestjs.md`. Porta 4000, Swagger em `/docs`
(JSON em `/docs/json`), health em `GET /saude`.

- Comandos: `pnpm api:dev` (raiz), `pnpm --filter @frota/api test|typecheck|build`.
  Config validada com zod em `src/config/config.ts`; variável nova vai lá e no `.env.example`.
- **Módulo novo = copie `src/veiculos/`**: `x.schema.ts` (DTOs zod, partindo de
  `@frota/domain`), `x.repositorio.ts` (classe abstrata + implementação Drizzle),
  `x.service.ts` (regra de aplicação + auditoria), `x.controller.ts` (fino), `x.module.ts`;
  registre o módulo em `src/app.module.ts`. Teste cada arquivo (guarda do pre-commit).
- **Banco:** só Drizzle de `@frota/db` (injete `@Inject(DB) db: Db`). Mudou tabela: skill
  `schema-banco`. Erros do Postgres viram 409/400 no `PgErrosFilter`.
- **JSON em snake_case** na entrada e na saída (contrato do agente em
  `apps/agent/agent/backend/http.py`). Dentro do código tudo é camelCase: o `ZodPipe`
  converte a entrada e o `SnakeCaseInterceptor` converte a saída. Não converta à mão.
- **Validação (R7):** `@Body(new ZodPipe(schema))`, `@Query(new ZodPipe(schema))` e
  `@Param('id', new ZodPipe(z.uuid()))`; documente com `@ApiCorpoZod` / `@ApiConsultaZod`.
- **Auth:** toda rota exige `Authorization: Bearer` (access token do Logto ou
  `API_SERVICE_TOKEN` do agente/MCP); rota aberta só com `@Publico()`. Quem chamou:
  `@UsuarioAtual() usuario: Autenticado`. Sem RBAC por enquanto (TODO no `AuthGuard`).
- **Auditoria (R4):** alteração relevante chama `AuditoriaService.registrar` com
  `atorId(usuario)` e `acao` no formato `entidade.verbo`, sem CPF/CNH em claro.
- **LGPD:** resposta com pessoa passa por `mascararDadosPessoais` (`src/comum/lgpd.ts`).
- **Idempotência:** gravação do agente manda `Idempotency-Key` = `id_mensagem`; as tabelas
  têm `id_mensagem` único. Se a chave já existe, devolva o registro existente (200).
- **DI:** classe injetada no construtor é import de valor (não `import type`): o SWC gera
  os metadados a partir dela.
- Teste HTTP de um módulo só: `criarAppModulo(Modulo, [[Repositorio, dublê]])` em`n  `src/**fixtures**/modulo.ts`(token`jwt:sub:papel:escopos`). Colunas `date` saem como`n `AAAA-MM-DD` (`dataIso`); subconsulta correlacionada sem join: nomes por extenso.
- Testes: HTTP com `criarAppTeste()` (`src/__fixtures__/app.ts`, sem banco nem Logto).
  Postgres real só com `DATABASE_URL_TESTE` (banco migrado e com seed); sem ela, `skipped`.
