# Deploy na AWS (EC2 + Docker Compose + Caddy)

Decisão e custos: [ADR 0006](../../docs/adr/0006-deploy-aws-ec2-compose.md). Infra:
[`infra/terraform`](../terraform/README.md) (`envs/dev/app.tf`).

Feito para a conta restrita do hackathon: **sem SSM** (Parameter Store, Run Command, Session
Manager), **sem instance profile** e **sem OIDC do GitHub**. O host clona a `main`, builda
as imagens nele mesmo e se atualiza sozinho a cada push.

```
Internet ──80/443──► Caddy ─┬─ app.<DOMAIN>         ► web:3000    (Next.js, PWA /campo)
  (EIP)    HTTPS LE         ├─ api.<DOMAIN>         ► api:4000    (NestJS)
                            ├─ auth.<DOMAIN>        ► logto:3001  (OIDC)
                            ├─ auth-admin.<DOMAIN>  ► logto:3002  (console, ADMIN_ALLOW_CIDRS)
                            └─ wa.<DOMAIN>          ► evolution:8080 (API e /manager, idem)
 22/SSH só de admin_allow_cidrs (chave gerada pelo Terraform)
 rede interna: agent:8000 (alias agente) · migrate (one-shot) · postgres · logto-db ·
               evolution-db · evolution-redis · agente-db · prime-mock
```

`DOMAIN` padrão: `<ip-com-traços>.sslip.io` (ex.: `app.54-232-10-20.sslip.io`), gratuito.

| Arquivo                   | O quê                                                                         |
| ------------------------- | ----------------------------------------------------------------------------- |
| `docker-compose.prod.yml` | todos os serviços, com `build:` de web, api e agent; variáveis explícitas     |
| `Caddyfile`               | proxy e HTTPS por subdomínio                                                  |
| `user-data.sh.tftpl`      | 1º boot: Docker, compose, buildx, swap 4 GiB, `/opt/frota/.env`, clone, timer |
| `scripts/deploy.sh`       | build das 3 imagens no host (uma por vez), `up -d --wait`, limpeza e disco    |
| `.env.example`            | todas as variáveis do compose e de onde vêm                                   |

## Como funciona

- **Config e segredos.** O Terraform gera os segredos internos (`random_password`: senhas dos
  bancos, chave da Evolution, cookie do Logto, token de serviço da API, token do webhook) e
  escreve tudo em `/opt/frota/.env` pelo user-data. A chave do OpenRouter vem da variável
  sensível `openrouter_api_key`. Ajustes depois do boot (Logto, Prime real) vão por SSH em
  `/opt/frota/.env.local`, que o deploy lê por cima e o Terraform não toca.
- **Trade-off aceito (hackathon):** o user-data, com os segredos, fica legível para quem tem
  `ec2:DescribeInstanceAttribute` na conta, e os segredos ficam no state do Terraform
  (`terraform.tfstate`, local e ignorado pelo git: não compartilhe). Para produção de
  verdade: Secrets Manager lido no boot com uma role da instância.
- **Deploy automático.** O timer systemd `frota-deploy` roda a cada 2 min (`deploy_poll_interval`):
  `git fetch` da `main`; se o commit mudou, `deploy.sh` builda api, web e agent no host e sobe
  o compose. O build leva uns 10 a 15 min numa t4g.medium. Um commit que falhou não é
  tentado de novo a cada ciclo, só com um commit novo ou `frota-deploy --force`.
- **Disco.** Cada build deixa uns 6 GB de cache do Docker, e o disco de 30 GB encheu em 29/11
  (`ENOSPC`). Depois de um deploy ok, o `deploy.sh` roda `docker builder prune -af` (o build
  seguinte começa sem cache) e apaga imagens com mais de 72 h. O log avisa
  (`deploy: AVISO disco em N %`) quando o disco passa de 80 % (`DISCO_LIMITE`); se isso
  acontece antes do build, o cache é apagado antes de buildar.
- **`.env.local` salvo no Windows.** O `deploy.sh` tira os `\r` do arquivo antes de lê-lo
  (o `\r` no fim do valor quebrava a assinatura da AWS no S3 e no Rekognition). A api e o
  agente também removem espaços e `\r` das pontas das credenciais ao ler a config.
- **Banco.** Postgres em container (`enable_rds = false`, perfil `db-local`). Antes da api, o
  one-shot `migrate` (imagem da api, `node dist/migrar.cli.js`) aplica as migrações de
  `packages/db/drizzle` e, com `seed_simulado = true` (padrão), grava os dados simulados da
  demo (idempotente: IDs fixos + `ON CONFLICT`; só acrescenta uma linha `seed.executado` no
  `audit_log` por deploy). Se o migrate falhar, a api não sobe.
- **Fotos (S3).** O host não tem role. Com uma access key (variáveis `s3_access_key_id` e
  `s3_secret_access_key`, ou `create_app_user = true` numa conta onde o Terraform consegue
  ler o IAM), a API grava no bucket `frota-dev-evidencias-<conta>`. Sem chave, a API usa
  `STORAGE_DRIVER=local` no volume Docker `api-storage` (some se a máquina for recriada).
  Nesta conta o padrão é `create_app_user = false`: o IAM aceita `CreateUser`, mas nega
  `GetUser`, `GetPolicy` e `ListAccessKeys`, que o Terraform chama logo depois de criar, e o
  apply falharia.
- **Agente → API.** `BACKEND_MODO=api`, `BACKEND_URL=http://api:4000` e `BACKEND_TOKEN` = o
  mesmo `API_SERVICE_TOKEN` da api. `BACKEND_MODO=mock` no `.env.local` volta para os dados
  falsos.
- **Web.** Sem sessão simulada em produção. Até o Logto ser configurado (passo 4), o app
  mostra "Login não configurado" em `/conta` (o `/login` manda para lá).

## Primeiro deploy (uma pessoa, dona da conta)

Pré-requisitos: AWS CLI v2 com o perfil da conta (`AWS_PROFILE=hackalucas`), Terraform e
`bash` (Git Bash no Windows). O repositório precisa ser público (o host clona por HTTPS sem
credencial) e o código precisa estar na `main` (o PR de `feat/integracao-mvp` mergeado).

1. **`terraform.tfvars`** em `infra/terraform/envs/dev` (ignorado pelo git):
   ```hcl
   aws_account_id    = "404268098465"
   aws_region        = "us-east-1"
   acme_email        = "voce@exemplo.com"
   admin_allow_cidrs = ["<seu-ip>/32"]   # SSH, console do Logto e Evolution
   # openrouter_api_key = "sk-or-..."    # ou export TF_VAR_openrouter_api_key=...
   # s3_access_key_id     = "AKIA..."    # opcional: fotos no S3 (senão volume local)
   # s3_secret_access_key = "..."
   ```
2. **Terraform.** `terraform plan` e `terraform apply` em `infra/terraform/envs/dev`. Depois:
   ```bash
   terraform output app_urls
   terraform output -raw app_host_ssh_private_key > frota-dev.pem && chmod 600 frota-dev.pem
   terraform output -raw app_host_ssh
   ```
3. **Esperar o primeiro build** (uns 15 min depois do boot). Para acompanhar:
   ```bash
   ssh -i frota-dev.pem ec2-user@<ip>
   sudo journalctl -fu frota-deploy        # build e up
   sudo tail -f /var/log/cloud-init-output.log   # 1º boot
   ```
   Conferir: `curl https://api.<DOMAIN>/saude` → `{"status":"ok","banco":"ok"}`;
   `sudo docker ps -a` mostra `frota-migrate-1` em `Exited (0)` e os outros `healthy`.
4. **Logto no domínio.**
   1. Abra `https://auth-admin.<DOMAIN>` e crie a conta: **o primeiro usuário vira admin**,
      faça isso logo depois do deploy (por isso restrinja `admin_allow_cidrs`).
   2. Crie o papel e o app M2M como em [`infra/logto/README.md`](../logto/README.md) §1.
   3. No seu terminal, rode o bootstrap contra o Logto publicado:
      ```bash
      LOGTO_ENDPOINT=https://auth.<DOMAIN> WEB_BASE_URL=https://app.<DOMAIN> \
      LOGTO_M2M_APP_ID=... LOGTO_M2M_APP_SECRET=... pnpm logto:bootstrap
      ```
      Ele cria recurso, papéis e o app **Frota Web** com redirect
      `https://app.<DOMAIN>/callback`. Se `apps/web/.env.local` já existir, só imprime as
      linhas: copie `LOGTO_APP_ID` e `LOGTO_APP_SECRET` (o cookie secret já está no host).
   4. No host, acrescente em `/opt/frota/.env.local` (valores sem aspas simples) e refaça o
      deploy:
      ```bash
      sudo vi /opt/frota/.env.local
      # LOGTO_APP_ID='...'
      # LOGTO_APP_SECRET='...'
      # LOGTO_M2M_APP_ID='...'       opcional: gestão de usuários da api (/usuarios)
      # LOGTO_M2M_APP_SECRET='...'
      sudo frota-deploy --force
      ```
   5. Dê um papel (ex. `gestao_frota`) ao seu usuário no console e entre em
      `https://app.<DOMAIN>`.
5. **WhatsApp (Evolution + webhook do agente).** No host:
   ```bash
   sudo docker exec -it frota-agent-1 python scripts/configurar_evolution.py --numero 5566999990000
   ```
   O script cria a instância `EVOLUTION_INSTANCE` (`frota`), configura o webhook
   `http://agente:8000/webhook/evolution` (rede interna, com `x-webhook-token`) e devolve o
   código de pareamento. Para ler o QR: `https://wa.<DOMAIN>/manager` com o
   `EVOLUTION_API_KEY` de `/opt/frota/.env`. Use um chip de teste.

## Atualizar

- **Código:** push na `main`. Em até 2 min o host percebe, builda e sobe. Forçar ou repetir:
  `sudo frota-deploy --force`. Voltar uma versão: `git revert` na `main`.
- **Config:** `/opt/frota/.env.local` no host e `sudo frota-deploy --force`. Opcionais:
  `PRIME_API_URL` e `PRIME_API_TOKEN` (Prime real), `EVOLUTION_MODO=evolution` (web usa a
  Evolution de verdade), `MOCK_TELEFONES`, `NUMEROS_PERMITIDOS`, `SETOR_FROTA_CONTATO`,
  `SEED_SIMULADO=0` (para de gravar o seed a cada deploy).
- **Segredos do Terraform:** o user-data só roda no primeiro boot e o Terraform ignora
  mudanças nele. Para aplicar segredos ou variáveis novas, recrie a máquina (perde os
  volumes: bancos internos, Logto, sessão do WhatsApp):
  `terraform apply -replace=module.app_host[0].aws_instance.this`. Para uma troca pontual,
  edite `/opt/frota/.env.local`.
- **Domínio próprio:** `domain = "frota.exemplo.com.br"` (e `route53_zone_name`, se a zona
  estiver no Route 53; senão crie os registros A no seu DNS) → recrie a máquina como acima.
  Refaça o passo 4.3 com o novo `WEB_BASE_URL` (redirect do Logto).

## Operação no host

```bash
ssh -i frota-dev.pem ec2-user@<ip>
sudo docker ps -a                                  # frota-<serviço>-1
sudo docker logs -f --tail 100 frota-api-1
sudo docker logs frota-migrate-1                   # migrações (e seed) do último deploy
sudo journalctl -u frota-deploy --since -1h        # deploys
sudo systemctl list-timers frota-deploy            # próximo ciclo
sudo frota-deploy --force                          # deploy do commit atual da main
sudo env SEED_SIMULADO=1 frota-deploy --force      # idem, gravando os dados simulados
cat /opt/frota/deployed-sha /opt/frota/failed-sha  # último ok / último que falhou
```

## Opcional (contas com SSM e OIDC)

`enable_ecr = true` cria os repositórios do ECR e `github_repository` a role de deploy do
GitHub; o workflow `images.yml` publica as imagens quando a variável `AWS_DEPLOY_ROLE_ARN`
existe no repo. O host desta configuração não usa o ECR: para puxar de lá, defina
`IMAGE_REPO=<registry>/frota-dev` no `.env.local` e troque o build por `pull` no
`deploy.sh`. O job de deploy do workflow usa SSM Run Command e não funciona nesta conta.

## Pendências

- [ ] Backup dos volumes (Postgres do app, Logto, Evolution) em snapshot do EBS.
- [ ] Alerta de custo (AWS Budgets) e logs no CloudWatch.
- [ ] Segredos no Secrets Manager em vez do user-data, quando houver role na instância.
