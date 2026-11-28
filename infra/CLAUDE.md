# infra · ambiente local e nuvem

## Local (docker compose)

| Serviço      | Porta       | Variável em `infra/.env`          |
| ------------ | ----------- | --------------------------------- |
| `postgres`   | 5432        | `POSTGRES_PORT`                   |
| `logto`      | 3001 / 3002 | `LOGTO_PORT` / `LOGTO_ADMIN_PORT` |
| `prime-mock` | 4010        | `PRIME_MOCK_PORT`                 |
| `api`        | 4000        | `API_PORT` (perfil `api`)         |

- `pnpm infra:up` / `pnpm infra:down` (os volumes continuam). Estado:
  `docker compose -f infra/docker-compose.yml ps`; logs: o mesmo com `logs <serviço>`.
- `down -v` apaga os bancos e a configuração do Logto: só com pedido explícito.
- Trocou uma porta: ajuste quem consome (`DATABASE_URL` em `packages/db/.env`;
  `LOGTO_ENDPOINT` e `PRIME_API_URL` em `apps/web/.env.local` e `infra/.env`).
- Não há storage local: evidências vão para o bucket S3 (ADR 0001).
- Logto na primeira vez: `infra/logto/README.md`. O mock do Prime (`prime-mock/server.mjs`)
  segue o contrato de `packages/integrations`.

## Nuvem (`terraform/`, AWS)

- Agentes rodam só `terraform fmt`, `init -backend=false`, `validate` e `plan`. `apply` e
  `destroy` ficam com uma pessoa (bloqueados em `.claude/settings.json`).
- Um módulo pequeno por recurso em `terraform/modules/`; ambientes em `terraform/envs/<env>`.
- Segredo nunca em `.tf` nem `.tfvars` versionado: segredos internos do host saem de
  `random_password`; os de fora entram por variável `sensitive` (`terraform.tfvars` local,
  ignorado pelo git, ou `TF_VAR_`). A conta do hackathon não tem SSM.
- Antes de commitar: `terraform fmt -recursive infra/terraform` e `validate` em cada env.

## Deploy (`deploy/`, ADR 0006)

- 1 EC2 com `deploy/docker-compose.prod.yml` e Caddy (HTTPS, `<ip>.sslip.io`); o host clona
  a `main`, builda as imagens e se atualiza por timer (deploy a cada push). Acesso por SSH
  só de `admin_allow_cidrs`. O `.env` do host vem do user-data (Terraform) e de
  `/opt/frota/.env.local`: nunca escreva segredo em arquivo do repo nem no compose.
- Serviço novo no compose: variáveis explícitas em `environment:` e o nome em
  `deploy/.env.example`. Imagem nova: `build:` no compose, o nome no laço de
  `deploy/scripts/deploy.sh` e na matriz de `.github/workflows/images.yml`.
- Agentes não disparam o deploy, não fazem push direto na `main` para "testar" o host e não
  rodam `apply`: isso fica com uma pessoa.

Skill: `infra-local`. Passo a passo da nuvem: `infra/terraform/README.md` e
`infra/deploy/README.md`.
