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
- os 7 papéis do PLANNING.md §5 com seus escopos;
- o app **Frota Web** (Traditional), redirect `http://localhost:3000/callback`;
- com `LOGTO_DEMO_PASSWORD` definido, um usuário `demo_<papel>` por papel.

Na primeira execução grava `apps/web/.env.local` com ID, secret e um cookie secret
aleatório. Se o arquivo já existir, só imprime as linhas para colar.

## 3. Dar um papel a um usuário (manual)

Console → **User management** → usuário → aba **Roles** → **Assign roles**.
Saia e entre de novo no app para o ID token trazer os papéis novos.
