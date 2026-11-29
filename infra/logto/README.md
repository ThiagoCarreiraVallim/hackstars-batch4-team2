# Logto local

Logto auto-hospedado (imagem `svhd/logto:1.46`) com Postgres próprio (`logto-db`).

| URL                   | Para quê                 |
| --------------------- | ------------------------ |
| http://localhost:3001 | OIDC, sign-in, APIs      |
| http://localhost:3002 | Console de administração |

## 1. Primeira vez: app M2M (manual, uma vez por máquina)

O script de bootstrap usa a Management API, que exige um app machine-to-machine.
Esse primeiro app precisa ser criado no console:

1. `pnpm infra:up` e espere o `logto` ficar `healthy`:
   `docker compose -f infra/docker-compose.yml ps`
2. Abra http://localhost:3002 e clique em **Create account**. O primeiro usuário vira o
   administrador do Logto local.
3. Crie o papel de acesso à Management API:
   1. Menu lateral **Roles** → **Create role**.
   2. **Role name**: `management-api-m2m`. **Role type**: **Machine-to-machine**.
   3. **Assign permissions** → recurso **Logto Management API** → marque **all**.
   4. **Create role**.
4. Crie o app:
   1. Menu lateral **Applications** → **Create application**.
   2. Na seção **Machine-to-machine**, escolha **Machine-to-machine** → **Start building**
      (ou **Create**).
   3. **Application name**: `bootstrap-frota` → **Create application**.
   4. No diálogo **Assign machine-to-machine roles**, selecione `management-api-m2m` →
      **Assign roles**. Se fechou o diálogo: abra o app → aba **Machine-to-machine roles**
      → **Assign roles**.
5. Na página do app copie **App ID** e **App secret** para `infra/.env`:
   ```env
   LOGTO_M2M_APP_ID=...
   LOGTO_M2M_APP_SECRET=...
   ```

> Os rótulos acima são do console em inglês. Com o navegador em português, os nomes
> mudam (ex.: **Roles** → **Funções**), mas a ordem dos passos é a mesma.

## 2. Bootstrap

```bash
pnpm logto:bootstrap
```

Cria (ou completa, se já existir):

- recurso de API `https://api.frota.local` com os escopos de `packages/auth/src/rbac.ts`;
- os 4 níveis do PLANNING.md §5 (#127) com os escopos de `ROLE_SCOPES` (acrescenta o que falta
  e tira o que sobrou) e os papéis legados `admin_ti`, `financeiro` e `prestador` sem escopo;
- o app **Frota Web** (Traditional), redirect `http://localhost:3000/callback`;
- com `LOGTO_DEMO_PASSWORD` definido, um usuário `demo_<papel>` por nível (só os 4). O `demo_condutor`
  tem o celular do condutor da demo no seed (João Pereira da Silva, `5566999990001`,
  `TELEFONE_DEMO_CONDUTOR` em `packages/auth/src/demo.ts`): no primeiro acesso a API liga o
  usuário ao cadastro da pessoa pelo telefone, e o `/campo` abre direto. Se o `demo_condutor`
  já existia sem celular, o bootstrap grava o número; uma linha antiga em `usuarios` sem vínculo
  só se liga depois de `POST /auth/sincronizar`. A API precisa do M2M
  (`LOGTO_M2M_APP_ID`/`SECRET`) para ler o celular no Logto.

- tela de login FrotAI (#56): só usuário + senha, sem cadastro, logo e cores da marca
  (`customCss`), bloqueio após **5** senhas erradas por **60 min** (`sentinelPolicy`) e
  política de senha (8–64, sem senha vazada, sem sequência, sem `frotai`/`amazonia`/`senha`);
- frases pt-BR (`PUT /api/custom-phrases/pt-BR`, chaves abaixo);
- com `API_PUBLIC_URL`, o webhook **FrotAI API** (`PostSignIn` e `Identifier.Lockout` →
  `POST {API_PUBLIC_URL}/auth/eventos-logto`). O script imprime
  `LOGTO_WEBHOOK_SIGNING_KEY=...` para colar em `apps/api/.env`.

Na primeira execução grava `apps/web/.env.local` com ID, secret e um cookie secret
aleatório. Se o arquivo já existir, só imprime as linhas para colar.

## 2b. Migrar os papéis extintos (#127)

```bash
pnpm logto:migrar-papeis            # dry-run: só lista o que mudaria
pnpm logto:migrar-papeis --aplicar  # grava
```

Quem tem `admin_ti` passa a `gestao_frota`, `financeiro` a `diretoria`; `prestador` sai e, se
era o único papel, a conta fica sem acesso. Idempotente (rodar de novo não muda nada) e não
mexe em papéis de outros apps. O log tem só id e username da conta. Depois de aplicar, rode
`POST /auth/sincronizar` na API (ou espere o próximo login) para a tabela `usuarios` seguir o
Logto; a migração 0027 do banco já levou `usuarios.papel` e `papeis_logto`, com `audit_log`.
Em produção, quem roda é uma pessoa (agentes só no Logto local).

## 3. Dar um papel a um usuário (manual)

Console → **User management** → usuário → aba **Roles** → **Assign roles**.
Saia e entre de novo no app para o ID token trazer os papéis novos.

## 4. Login do condutor por celular (#56)

A pessoa do cadastro (`condutores`) entra com **qualquer celular** de `telefones_pessoa`:

1. `/entrar` (tela nossa) pede o celular; a API (`POST /auth/identificar`) devolve o código de
   acesso `p_<id do condutor sem hífens>`, que é o `username` da conta no Logto (não revela o
   telefone);
2. o web abre o Logto com o código preenchido (`login_hint`) e a pessoa digita a senha;
3. com senha temporária, a raiz manda para `/trocar-senha` e a API responde 403
   `troca_de_senha_obrigatoria` em tudo além de `GET /me` e `POST /me/senha`.

A conta no Logto é criada pelo **gestor** em **Pessoas e senhas** ("Gerar acesso"), que mostra
uma senha temporária de 6 dígitos uma vez. Usuários `demo_*` e de TI continuam entrando por
usuário e senha direto no Logto (`/login`).

Com `DEMO_ACESSO_RAPIDO=1` no web (#71), o `/entrar` mostra a caixa "Contas de teste" com um
botão por perfil (`/login?hint=demo_<papel>`, que abre o Logto com o usuário preenchido) e o
topo da gestão mostra "Trocar usuário (teste)" para `demo_*`. A troca grava a conta escolhida
num cookie de 5 min, faz logout (volta à raiz, o único `postLogoutRedirectUri` registrado) e a
raiz segue para o `/login` com essa conta. A senha de demonstração nunca chega ao web.

### Demo local

1. `pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm logto:bootstrap` (com
   `LOGTO_DEMO_PASSWORD` e `API_PUBLIC_URL=http://host.docker.internal:4000`) e cole a
   `LOGTO_WEBHOOK_SIGNING_KEY` em `apps/api/.env`. Suba a API (`pnpm api:dev`) e o web.
2. Entre como `demo_gestao_frota` em `/login`, abra **Pessoas e senhas** e clique em
   **Gerar acesso** numa pessoa do seed. Anote a senha (ela não aparece de novo).
3. Saia, abra `/entrar`, digite um celular da pessoa (do seed simulado, ex.
   `(66) 99999-0001`), digite a senha temporária no Logto e troque a senha.

### Frases e o que a 1.46 oferece

| Onde                    | Chave                                                                                             | Texto                               |
| ----------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------- |
| rótulo do identificador | `input.username`                                                                                  | Código de acesso (preenchido)       |
| senha errada            | `error.invalid_credentials` / `session.invalid_credentials`                                       | Senha incorreta.                    |
| bloqueio do sentinel    | `error.verification_blocked_too_many_attempts` / `session.verification_blocked_too_many_attempts` | Acesso bloqueado após 5 tentativas… |

`input.*` e `error.*` são de `@logto/phrases-experience`; `session.*` é o código de erro do
core (`@logto/phrases`). Se o Logto recusar as chaves de erro no `PUT`, o bootstrap grava só o
rótulo e a tela mostra o texto pt-BR padrão do Logto ("Muitas tentativas em pouco tempo…");
o `/entrar` mostra a mensagem do bloqueio antes, pelo espelho `usuarios.bloqueado_ate`.

Conferido no Logto local (`/api/swagger.json` da 1.46): `POST /api/sentinel-activities/delete`
existe e exige `{ targetType: "User", targets: [username] }`; `Identifier.Lockout` está entre
os eventos de webhook; `GET /api/hooks/:id/signing-key` **não** existe (só `PATCH`, que gira a
chave), por isso a chave sai do próprio hook (`signingKey`).
