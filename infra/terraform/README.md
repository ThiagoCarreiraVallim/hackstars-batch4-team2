# Terraform · AWS (dev)

Infra de nuvem do MVP, região padrão `sa-east-1`. Decisões: [ADR 0004](../../docs/adr/0004-infra-terraform-aws.md)
(Terraform) e [ADR 0006](../../docs/adr/0006-deploy-aws-ec2-compose.md) (hospedagem). Deploy do app:
[`infra/deploy/README.md`](../deploy/README.md).
O desenvolvimento local continua no docker-compose (`infra/`); isto é para o ambiente
compartilhado.

```
modules/
  network/        VPC, 2 sub-redes públicas + 2 privadas, sem NAT, endpoint S3, grupo do app
  s3-evidencias/  bucket privado, versionado, criptografado, Object Lock, lifecycle, CORS
  rds-postgres/   Postgres 17 privado, senha no Secrets Manager, backups
  iam-app/        política só do bucket (sem apagar), usuário IAM e role opcional
  ecr/            repositórios das imagens web, api e agent (scan no push, lifecycle)
  app-host/       EC2 (AMI AL2023 por data aws_ami) + SG 80/443 e SSH dos admins + key pair
  github-deploy/  role do GitHub Actions por OIDC (opcional, desligado: a conta não tem OIDC)
  dns/            registros A no Route 53 (opcional, desligado)
  rpa-prime-lambda/ ECR, segredo, Lambda (imagem com Chromium) e agendamentos do RPA do Prime
envs/dev/         compõe os módulos (app.tf = hospedagem); state local ou S3 (backend.tf)
```

## Custo aproximado (dev)

Faixas de referência, não cotação. Confira na [calculadora da AWS](https://calculator.aws)
para `sa-east-1` antes do primeiro apply.

| Recurso                                          | Custo                                              |
| ------------------------------------------------ | -------------------------------------------------- |
| VPC, sub-redes, rotas, gateway, endpoint S3, SGs | sem custo por hora                                 |
| S3 de evidências (poucos GB)                     | centavos a poucos US$/mês (por GB e requisições)   |
| RDS `db.t4g.micro` + 20 GiB gp3, sem Multi-AZ    | ~US$ 15–35/mês, a maior parte do total             |
| Segredo do RDS no Secrets Manager                | menos de US$ 1/mês                                 |
| IAM, SSM Parameter Store (padrão)                | sem custo                                          |
| NAT Gateway (**não** criado)                     | dezenas de US$/mês por NAT, por isso ficou de fora |
| EC2 `t4g.medium` + EIP + 30 GiB gp3 (host)       | ~US$ 48/mês (detalhe no ADR 0006)                  |
| ECR (poucos GB)                                  | menos de US$ 1/mês                                 |

Total esperado: ~US$ 75/mês com host e RDS; ~US$ 48 com `enable_rds = false` (Postgres em
container no host); perto de zero com `enable_app_host = false` e `enable_rds = false`. O RDS
pode ser parado por até 7 dias (a AWS religa sozinha depois); o disco continua sendo cobrado.

## Quem aplica

Uma pessoa do time, dona da conta, no terminal dela. Agentes de IA rodam só `fmt`,
`validate` e `plan` (`.claude/settings.json` bloqueia `apply` e `destroy`).

## Pré-requisitos

- Terraform ≥ 1.10 (a CI usa 1.15.8). Windows: `winget install Hashicorp.Terraform`.
- AWS CLI v2 com credenciais da conta de dev (perfil SSO de preferência).
  `aws sts get-caller-identity` precisa mostrar a conta certa.
- Credenciais nunca em arquivo do repo.

## Primeira vez (state local)

```bash
cd infra/terraform/envs/dev
cp terraform.tfvars.example terraform.tfvars    # aws_account_id, acme_email (e domain, opcional)
terraform init
terraform plan -out=dev.tfplan                  # revise: só criações, nada destruído
terraform apply dev.tfplan                      # o RDS leva uns 10 min
terraform output app_urls                       # https://app.<ip>.sslip.io etc.
```

Depois do apply, siga [`infra/deploy/README.md`](../deploy/README.md) › Primeiro deploy
(build no host, Logto e WhatsApp). Acesso por SSH com a chave do output
`app_host_ssh_private_key` (porta 22 só de `admin_allow_cidrs`).

Decida o Object Lock antes deste apply (seção Evidências): ele não muda depois sem recriar o
bucket.

## State remoto (S3 + lock)

Quando uma segunda pessoa for rodar o Terraform, mova o state para um bucket:

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=frota-tfstate-$ACCOUNT
aws s3api create-bucket --bucket "$BUCKET" --region sa-east-1 \
  --create-bucket-configuration LocationConstraint=sa-east-1
aws s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

O S3 já criptografa objetos novos por padrão (SSE-S3). Depois, descomente o bloco de
`envs/dev/backend.tf` com o nome do bucket e rode `terraform init -migrate-state`. O lock é
um arquivo `.tflock` no próprio bucket (`use_lockfile`), sem DynamoDB. Com `terraform plan`
sem mudanças, apague o `terraform.tfstate` local.

## Variáveis do app

Rode os comandos em `infra/terraform/envs/dev`.

| Variável                                   | De onde vem                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `S3_BUCKET`                                | `terraform output -raw s3_bucket`                                                    |
| `S3_REGION`                                | `terraform output -raw s3_region`                                                    |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | `aws iam create-access-key --user-name "$(terraform output -raw app_iam_user_name)"` |
| `S3_ENDPOINT`                              | vazio (AWS S3)                                                                       |
| `DATABASE_URL`                             | `database_url_template` + usuário e senha do segredo `database_secret_arn` (abaixo)  |

- **Chave de acesso:** criada por uma pessoa, fora do Terraform (assim o segredo não vai para
  o state). Entregue por gerenciador de senhas, nunca por chat ou commit. O IAM aceita duas
  chaves por usuário: crie a nova antes de apagar a antiga.
- **Senha do banco:**
  `aws secretsmanager get-secret-value --secret-id "$(terraform output -raw database_secret_arn)" --query SecretString --output text`
  devolve `{"username": ..., "password": ...}`. Aplique URL encoding na senha antes de montar o
  `DATABASE_URL`. O RDS gira essa senha a cada 7 dias: o app hospedado deve ler o segredo na
  inicialização (a role do app tem permissão) em vez de fixar no `.env`.
- **Banco privado:** do notebook não conecta. O dev local continua no Postgres do
  docker-compose. Migração e seed no RDS rodam de dentro da VPC (Pendências).
- **Segredos do host:** gerados aqui (`random_password`) e gravados em `/opt/frota/.env` pelo
  user-data (a conta do hackathon não tem SSM). Ficam no state e no user-data da instância
  (trade-off em `infra/deploy/README.md`). Os de fora (`LOGTO_APP_SECRET`,
  `PRIME_API_TOKEN`...) vão por SSH em `/opt/frota/.env.local`.

## Evidências (R5)

- O app não tem `Delete*` nem `PutObjectRetention`: não apaga nem encurta a proteção.
- Versionamento: sobrescrever guarda a versão anterior.
- Object Lock em `GOVERNANCE` por 30 dias (dev): só quem tem `s3:BypassGovernanceRetention`
  apaga uma versão protegida, e precisa pedir o bypass explicitamente. Em produção, considere
  `COMPLIANCE`: aí ninguém apaga antes do prazo, nem a conta root.
- Upload com checksum: ao gerar a URL pré-assinada de PUT, informe `ChecksumSHA256` (base64
  do SHA-256 que o app já calcula). O S3 recusa arquivo diferente e guarda o hash no objeto.
- Lifecycle: upload incompleto some em 7 dias, versão antiga em 90, objeto vai para
  `STANDARD_IA` em 30. `evidencias_retention_days` define a retenção (LGPD); `null` guarda sem
  prazo.

## Destruir (uma pessoa)

1. `db_deletion_protection = false` no `terraform.tfvars` e `terraform apply`.
2. Esvazie o bucket de evidências. Em `GOVERNANCE`, versões protegidas só saem com bypass; em
   `COMPLIANCE`, só depois do prazo.
3. `terraform destroy`. O RDS deixa o snapshot `frota-dev-final`, que é cobrado: apague à mão
   se não precisar.

## Validação (local e CI)

```bash
cd infra/terraform
terraform fmt -recursive
terraform -chdir=envs/dev init -backend=false
terraform -chdir=envs/dev validate
tflint --init && tflint --chdir=envs/dev --config="$PWD/.tflint.hcl"
```

A CI (`.github/workflows/terraform.yml`) roda o mesmo, sem credenciais, quando
`infra/terraform/` muda.

Mudou a versão de um provider: grave os hashes de todas as plataformas, senão o `init` com
`-lockfile=readonly` da CI (Linux) falha.

```bash
terraform -chdir=envs/dev providers lock -platform=linux_amd64 -platform=linux_arm64 \
  -platform=windows_amd64 -platform=darwin_amd64 -platform=darwin_arm64
```

## Pendências

- [ ] `envs/prod`: mesmos módulos com `multi_az`, Object Lock `COMPLIANCE` e state remoto.
- [x] Hospedagem do Logto, do Next, da API e do WhatsApp: `app.tf` (ADR 0006).
- [x] Migração e seed no deploy: one-shot `migrate` do compose (infra/deploy/README.md).
- [ ] Usuário Postgres próprio do app, com menos privilégio que o mestre.
- [ ] Alerta de custo (AWS Budgets) e CloudTrail com data events do bucket de evidências.
- [ ] Chave KMS própria (`kms_key_arn`), se a auditoria pedir.
