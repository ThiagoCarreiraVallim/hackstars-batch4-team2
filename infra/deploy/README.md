# Deploy na AWS (EC2 + Docker Compose + Caddy)

Decisão e custos: [ADR 0006](../../docs/adr/0006-deploy-aws-ec2-compose.md). Infra:
[`infra/terraform`](../terraform/README.md) (`envs/dev/app.tf`).

```
Internet ──80/443──► Caddy ─┬─ app.<DOMAIN>         ► web:3000    (Next.js, PWA /campo)
  (EIP)    HTTPS LE         ├─ api.<DOMAIN>         ► api:4000    (NestJS)
                            ├─ auth.<DOMAIN>        ► logto:3001  (OIDC)
                            ├─ auth-admin.<DOMAIN>  ► logto:3002  (console, ADMIN_ALLOW_CIDRS)
                            └─ wa.<DOMAIN>          ► evolution:8080 (API e /manager, idem)
 rede interna: agent:8000 (alias agente) · logto-db · evolution-db · evolution-redis ·
               agente-db · prime-mock · postgres (só sem RDS) ── RDS e S3 pela VPC
```

`DOMAIN` padrão: `<ip-com-traços>.sslip.io` (ex.: `app.54-232-10-20.sslip.io`), gratuito.

| Arquivo                     | O quê                                                                |
| --------------------------- | -------------------------------------------------------------------- |
| `docker-compose.prod.yml`   | todos os serviços; variáveis explícitas por serviço                  |
| `Caddyfile`                 | proxy e HTTPS por subdomínio                                         |
| `user-data.sh.tftpl`        | 1º boot: Docker, compose, swap, clone do repo, `frota-deploy`, timer |
| `scripts/render-env.sh`     | SSM Parameter Store (+ segredo do RDS) → `/opt/frota/.env`           |
| `scripts/deploy.sh`         | login no ECR, `pull`, `up -d --wait`, limpeza                        |
| `scripts/criar-segredos.sh` | cria os segredos internos aleatórios no SSM (roda uma pessoa)        |
| `.env.example`              | todas as variáveis do compose e de onde vêm                          |

## Primeiro deploy (uma pessoa, dona da conta)

Pré-requisitos: AWS CLI v2 com a conta de dev, o
[plugin do Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html),
Terraform, `bash` (Git Bash no Windows) e acesso de admin ao repositório no GitHub.

1. **Terraform.** Em `infra/terraform/envs/dev`, preencha `acme_email` no `terraform.tfvars`
   e rode `plan` e `apply` ([passo a passo](../terraform/README.md#primeira-vez-state-local)).
   Anote os outputs:
   ```bash
   terraform output app_urls
   terraform output -raw github_deploy_role_arn
   terraform output -raw app_host_instance_id
   ```
2. **Segredos internos** (senhas dos bancos internos, chave da Evolution, cookie do Logto,
   token de serviço da API, token do webhook):
   ```bash
   infra/deploy/scripts/criar-segredos.sh /frota/dev/ sa-east-1
   ```
3. **Segredos de fora**, um por vez, sem ficar no histórico:
   ```bash
   read -rs V && aws ssm put-parameter --type SecureString --name /frota/dev/openrouter-api-key --value "$V"
   ```
   `openrouter-api-key` (agente). Opcionais: `prime-api-token` e `prime-api-url` (Prime real),
   `evolution-modo` (`evolution` para o web usar a Evolution de verdade), `mock-telefones`,
   `numeros-permitidos`, `setor-frota-contato`. `logto-app-id` e `logto-app-secret` vêm no
   passo 6. Parâmetro de config sem segredo pode ser `--type String`.
4. **GitHub** → Settings › Secrets and variables › Actions › **Variables** (não são
   segredos): `AWS_DEPLOY_ROLE_ARN` e `DEPLOY_INSTANCE_ID` (outputs do passo 1).
   Opcionais: `AWS_REGION`, `ECR_REPOSITORY_PREFIX`, `IMAGE_PLATFORM`.
5. **Imagens e deploy.** Actions › **images** › Run workflow (branch `main`, `deploy` marcado).
   O build publica `web`, `api` e `agent` com a tag do commit e o job de deploy roda
   `frota-deploy <sha>` no host pelo SSM. Serviço sem imagem (ex.: api antes do Dockerfile)
   fica fora, com aviso no log. Na primeira subida o Caddy emite os certificados (até 1 min).
6. **Logto no domínio.**
   1. Abra `https://auth-admin.<DOMAIN>` e crie a conta: **o primeiro usuário vira admin**,
      faça isso logo depois do deploy (ou limite `admin_allow_cidrs` no Terraform antes).
   2. Crie o papel e o app M2M como em [`infra/logto/README.md`](../logto/README.md) §1.
   3. No seu terminal, rode o bootstrap contra o Logto publicado:
      ```bash
      LOGTO_ENDPOINT=https://auth.<DOMAIN> WEB_BASE_URL=https://app.<DOMAIN> \
      LOGTO_M2M_APP_ID=... LOGTO_M2M_APP_SECRET=... pnpm logto:bootstrap
      ```
      Ele cria recurso, papéis e o app **Frota Web** com redirect
      `https://app.<DOMAIN>/callback`. Se `apps/web/.env.local` já existir, só imprime as
      linhas: copie `LOGTO_APP_ID` e `LOGTO_APP_SECRET` (o cookie secret já está no SSM).
   4. Grave no SSM e refaça o deploy (passo 5, ou `frota-deploy` no host):
      ```bash
      read -rs V && aws ssm put-parameter --type SecureString --name /frota/dev/logto-app-id --value "$V"
      read -rs V && aws ssm put-parameter --type SecureString --name /frota/dev/logto-app-secret --value "$V"
      ```
7. **WhatsApp (Evolution + webhook do agente).** Entre no host e rode o script do agente:
   ```bash
   aws ssm start-session --target <instance-id>
   sudo docker exec -it frota-agent-1 python scripts/configurar_evolution.py --numero 5566999990000
   ```
   O script cria a instância `EVOLUTION_INSTANCE` (`frota`), configura o webhook
   `http://agente:8000/webhook/evolution` (rede interna, com `x-webhook-token`) e devolve o
   código de pareamento. Para ler o QR: `https://wa.<DOMAIN>/manager` com a
   `evolution-api-key` do SSM. Use um chip de teste.

## Atualizar

- **Código:** merge na `main` publica as imagens; depois Actions › images › Run workflow
  (deploy). Para voltar uma versão, rode `frota-deploy <sha-antigo>` no host (as imagens dos
  últimos 15 commits ficam no ECR).
- **Segredo ou config:** `aws ssm put-parameter --overwrite ...` e rode o deploy de novo, ou
  `sudo /opt/frota/repo/infra/deploy/scripts/deploy.sh --refresh` no host. O timer
  `frota-refresh` já faz isso todo dia (a senha do RDS gira a cada 7 dias).
- **Domínio próprio:** `domain = "frota.exemplo.com.br"` (e `route53_zone_name`, se a zona
  estiver no Route 53; senão crie os registros A no seu DNS) → `terraform apply` → deploy.
  Refaça o passo 6.3 com o novo `WEB_BASE_URL` (redirect do Logto).

## Operação no host

```bash
aws ssm start-session --target <instance-id>       # shell sem SSH
sudo docker ps                                     # frota-<serviço>-1
sudo docker logs -f --tail 100 frota-web-1
sudo cat /var/log/cloud-init-output.log            # 1º boot
sudo frota-deploy main                             # deploy da main com a tag main
```

## Pendências

- [ ] Migração e seed do banco do app no deploy (depende do `apps/api`, ADR 0005).
- [ ] Backup dos volumes internos (Logto, Evolution) em snapshot do EBS (AWS Backup).
- [ ] Alerta de custo (AWS Budgets) e CloudWatch Agent para logs e memória.
- [ ] Deploy automático em push na `main` depois do primeiro deploy validado.
