# ADR 0003 · Autenticação e perfis com Logto

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

R2 exige acesso por perfil (7 papéis do PLANNING §5); R3 exige OIDC e segredos fora do código.
Logto auto-hospedado foi a escolha do time.

## Decisão

- **Logto OSS** `svhd/logto:1.46` no docker-compose, com Postgres próprio (`logto-db`),
  portas 3001 (OIDC/API) e 3002 (console).
- **Web:** app _Traditional_ com `@logto/next` (server actions do App Router): rotas
  `/conta` (entrar/sair, mostra papéis) e `/callback`. A config é lida do ambiente na hora do
  uso, então o build roda sem Logto e sem rede.
- **Papéis no ID token:** o app pede o escopo `roles`; a claim `roles` alimenta a UI.
- **API:** recurso `https://api.frota.local` com escopos `recurso:acao`
  (`veiculos:ler`, `fechamento:aprovar`…). Papel → escopos em `packages/auth/src/rbac.ts`,
  fonte única usada pelo app, pelo backend e pelo bootstrap.
- **Backend (qualquer um):** valida o access token pelo JWKS do Logto com
  `createLogtoTokenVerifier` (jose): issuer `{endpoint}/oidc`, audience = recurso, sem segredo.
  Autorização com `can(user, escopo)`, negando por padrão.
- **Escopo por dado** (ex.: gestor só vê a própria filial) é regra do backend, não do Logto.
- **Bootstrap** idempotente via Management API (`pnpm logto:bootstrap`), autenticado por um
  app M2M criado à mão uma vez (`infra/logto/README.md`).

## Consequências

- Mudar permissões = editar `rbac.ts` e rodar o bootstrap de novo (ele só adiciona; remoções
  são manuais no console).
- O ID token só traz papéis novos depois de sair e entrar de novo.
- Produção exige HTTPS (`cookieSecure` liga sozinho com `https://`) e `LOGTO_COOKIE_SECRET`
  forte.
