# packages/auth · papéis e escopos (Logto)

Não depende de Next: serve ao app web e a qualquer backend.

- `src/rbac.ts` é a fonte única dos 4 níveis (`ROLES`, rótulo de tela em `ROLE_LABELS`,
  PLANNING §5), escopos (`SCOPES`, formato `recurso:acao`, rótulo em pt-BR) e do mapa
  `ROLE_SCOPES`. Papéis extintos no #127 (`PAPEIS_LEGADOS`) não têm escopo; `migrarPapeis` e
  `planoMigracaoPapeis` dizem para onde vai quem os tinha.
- `src/matriz.ts` é a matriz função × nível da issue #127 (`MATRIZ`, `podeFuncao`). Regra que
  depende só do nível usa `podeFuncao` (API: `@ExigeFuncao`); o resto, escopo com `can()`.
  `matriz.test.ts` cobre cada linha para os 4 níveis: mudou a matriz, mude o teste junto.
- `can(user, escopo)` nega por padrão. Se o token traz escopos, eles mandam; senão, deriva dos
  papéis do ID token.
- Restrição por dado (gestor de departamento só vê a filial e os setores dele) é regra do
  backend, não do Logto.
- `src/jwt.ts`: `createLogtoTokenVerifier` valida o access token pelo JWKS (issuer
  `{endpoint}/oidc`, audience = recurso), sem segredo. Em teste, passe `jwks` local.
- Ver dado pessoal sem máscara exige `dados_pessoais:ler` (R1); rotas, `telemetria:ler` (R6).
- Cobertura mínima de 80 %.

## Mudar permissões

1. Edite `SCOPES`/`ROLE_SCOPES` (e `MATRIZ`, se a função mudou) e os testes em
   `src/rbac.test.ts` e `src/matriz.test.ts`.
2. `pnpm logto:bootstrap`: deixa os escopos de cada nível iguais a `ROLE_SCOPES` (acrescenta e
   tira) e esvazia os papéis legados. Quem ainda tem papel legado: `pnpm logto:migrar-papeis`
   (dry-run; `--aplicar` grava). Em produção quem roda é uma pessoa.
3. Quem já está logado precisa sair e entrar para o token trazer a mudança.
