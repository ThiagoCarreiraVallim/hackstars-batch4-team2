# Hospedagem do MVP (ADR 0006) numa conta restrita (sem SSM, sem instance profile, sem OIDC
# do GitHub): 1 EC2 com Docker Compose + Caddy que clona a main, builda as imagens e se
# atualiza sozinha (timer). Passo a passo: infra/deploy/README.md.
#
# Segredos internos: random_password aqui, gravados no .env do host pelo user-data.
# Trade-off aceito para o hackathon: o user-data (e portanto os segredos) fica legível para
# quem tem ec2:DescribeInstanceAttribute na conta, e tudo fica no state do Terraform.

locals {
  host_ip = one(aws_eip.host[*].public_ip)

  # Domínio gratuito: 54.232.1.2 -> 54-232-1-2.sslip.io (o sslip.io resolve o IP do nome).
  domain = var.enable_app_host ? coalesce(var.domain, "${replace(local.host_ip, ".", "-")}.sslip.io") : null

  hostnames = {
    app        = "app"
    api        = "api"
    auth       = "auth"
    auth_admin = "auth-admin"
    wa         = "wa"
  }
  urls = var.enable_app_host ? { for k, h in local.hostnames : k => "https://${h}.${local.domain}" } : {}

  # sem distinct(): com o IP ainda desconhecido no plan, o tamanho da lista precisa ser fixo
  app_origins = concat(var.app_origins, var.enable_app_host ? [local.urls.app] : [])

  # S3 das fotos: chave criada aqui (create_app_user) ou passada por variável; sem nenhuma,
  # a API grava no volume Docker api-storage (STORAGE_DRIVER=local)
  app_access_key = var.enable_app_host && var.create_app_user && var.create_app_access_key
  s3_key_id      = local.app_access_key ? aws_iam_access_key.app[0].id : var.s3_access_key_id
  s3_key_secret  = local.app_access_key ? aws_iam_access_key.app[0].secret : var.s3_secret_access_key
  s3_driver      = nonsensitive(var.s3_access_key_id != "") || local.app_access_key ? "s3" : "local"

  # segredos internos do host (nomes = variáveis do docker-compose.prod.yml)
  segredos = toset([
    "LOGTO_DB_PASSWORD", "LOGTO_COOKIE_SECRET", "API_SERVICE_TOKEN", "EVOLUTION_API_KEY",
    "EVOLUTION_DB_PASSWORD", "AGENTE_DB_PASSWORD", "POSTGRES_PASSWORD", "WEBHOOK_TOKEN",
  ])
}

resource "random_password" "host" {
  for_each = var.enable_app_host ? local.segredos : toset([])

  length  = 40
  special = false # vão em URL de banco e no .env sem escape
}

# Credencial do S3 das fotos (o host não tem role). Política só do bucket (modules/iam-app).
resource "aws_iam_access_key" "app" {
  count = local.app_access_key ? 1 : 0

  user = module.app_iam[0].user_name
}

# IP fixo do host, alocado antes da instância (o domínio sslip.io vai no user-data)
resource "aws_eip" "host" {
  count  = var.enable_app_host ? 1 : 0
  domain = "vpc"

  tags = { Name = "${local.name}-app" }
}

module "ecr" {
  source = "../../modules/ecr"
  count  = var.enable_app_host && var.enable_ecr ? 1 : 0

  name         = local.name
  repositories = ["web", "api", "agent"]
}

module "app_host" {
  source = "../../modules/app-host"
  count  = var.enable_app_host ? 1 : 0

  name                     = local.name
  vpc_id                   = module.network.vpc_id
  subnet_id                = module.network.public_subnet_ids[0]
  extra_security_group_ids = [module.network.app_security_group_id]
  eip_allocation_id        = aws_eip.host[0].id
  ssh_allow_cidrs          = var.admin_allow_cidrs
  architecture             = var.app_architecture
  instance_type            = var.app_instance_type
  root_volume_size         = var.app_root_volume_size

  user_data = templatefile("${path.module}/../../../deploy/user-data.sh.tftpl", {
    repo_url        = var.deploy_repo_url
    repo_ref        = var.deploy_repo_ref
    compose_version = var.docker_compose_version
    poll_interval   = var.deploy_poll_interval
    swap_size_mb    = var.swap_size_mb
    # .env do docker-compose.prod.yml (valores sem aspas simples nem quebra de linha)
    env = merge(
      {
        DOMAIN               = local.domain
        ACME_EMAIL           = var.acme_email
        ADMIN_ALLOW_CIDRS    = join(" ", var.admin_allow_cidrs)
        AWS_REGION           = var.aws_region
        S3_BUCKET            = module.evidencias.bucket_name
        S3_REGION            = var.aws_region
        STORAGE_DRIVER       = local.s3_driver
        S3_ACCESS_KEY_ID     = local.s3_key_id
        S3_SECRET_ACCESS_KEY = local.s3_key_secret
        SEED_SIMULADO        = var.seed_simulado ? "1" : "0"
        OPENROUTER_API_KEY   = var.openrouter_api_key
        DATABASE_URL = var.enable_rds ? "" : (
          "postgres://frota:${random_password.host["POSTGRES_PASSWORD"].result}@postgres:5432/frota"
        )
        DB_LOCAL = var.enable_rds ? "0" : "1"
      },
      { for k, v in random_password.host : k => v.result },
    )
  })
}

module "github_deploy" {
  source = "../../modules/github-deploy"
  count  = var.enable_app_host && var.enable_ecr && var.github_repository != null ? 1 : 0

  name                 = local.name
  repository           = var.github_repository
  create_oidc_provider = var.create_github_oidc_provider
  ecr_repository_arns  = module.ecr[0].repository_arns
  instance_arn         = module.app_host[0].instance_arn
}

module "dns" {
  source = "../../modules/dns"
  count  = var.enable_app_host && var.route53_zone_name != null ? 1 : 0

  zone_name = var.route53_zone_name
  hostnames = [for h in values(local.hostnames) : "${h}.${local.domain}"]
  ip        = local.host_ip
}
