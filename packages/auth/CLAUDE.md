# packages/auth · papéis e escopos (Logto)

Não depende de Next: serve ao app web e a qualquer backend.

- `src/rbac.ts` é a fonte única de papéis (`ROLES`, PLANNING §5), escopos (`SCOPES`, formato
  `recurso:acao`, rótulo em pt-BR) e do mapa `ROLE_SCOPES`.
- `can(user, escopo)` nega por padrão. Se o token traz escopos, eles mandam; senão, deriva dos
  papéis do ID token.
- Restrição por dado (gestor só vê a própria filial, prestador só os veículos vinculados) é
  regra do backend, não do Logto.
- `src/jwt.ts`: `createLogtoTokenVerifier` valida o access token pelo JWKS (issuer
  `{endpoint}/oidc`, audience = recurso), sem segredo. Em teste, passe `jwks` local.
- Ver dado pessoal sem máscara exige `dados_pessoais:ler` (R1); rotas, `telemetria:ler` (R6).
- Cobertura mínima de 80 %.

## Mudar permissões

1. Edite `SCOPES`/`ROLE_SCOPES` e os testes em `src/rbac.test.ts`.
2. `pnpm logto:bootstrap` (só adiciona; remover escopo ou papel é manual no console).
3. Quem já está logado precisa sair e entrar para o token trazer a mudança.
