# apps/api · Express + Prisma (ADR 0005, proposto)

- Camadas: `routes` → `controllers` (HTTP e zod) → `services` (regra) → `repositories` (Prisma).
  Cada camada é uma classe e recebe a anterior pelo construtor (`createApp` monta tudo), então os testes usam repositórios falsos.
- Prisma é **somente leitura**: o schema é do Drizzle (`packages/db`). Depois de uma migração,
  rode `pnpm --filter @frota/api prisma:pull`. Nunca `prisma migrate` nem `db push`.
- Entrypoint em `src/server.cli.ts`. `DATABASE_URL` e `PORT` em `apps/api/.env` (modelo: `.env.example`).
- `/usuarios` (CRUD) usa a Management API do Logto: `LogtoManagementClient` (token M2M em
  cache) → `UsuarioRepository` → `UsuarioService` → `UsuarioController`. Exige token do Logto
  com `usuarios:gerir` (`AuthMiddleware`). Credenciais M2M em `apps/api/.env` (mesmas de
  `infra/.env`). Em dev sem Logto logado (sessão simulada do web): `AUTH_DISABLED=1`.
- Alterações de usuário vão para o `audit_log` (`usuario.criado|atualizado|excluido`), nunca com senha.
- `pnpm lembretes:checklist` (`src/lembrete-checklist.cli.ts`): `LembreteChecklistService` →
  `ChecklistPendenteRepository` (mock, `TODO(F03)`) + `AgenteClient` (`POST /lembretes/checklist`
  do `apps/agent`, token `AGENTE_LEMBRETE_TOKEN`). Agendamento diário é externo (crontab/EventBridge).
- Prisma só lê, exceto INSERT em `audit_log`. `/veiculos` ainda não tem autenticação: não exponha rotas de escrita nem dados pessoais nela.
