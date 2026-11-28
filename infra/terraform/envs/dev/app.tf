# Hospedagem do MVP (ADR 0006): ECR + 1 EC2 (Docker Compose + Caddy) + deploy do GitHub
# Actions por OIDC/SSM + DNS opcional. Passo a passo: infra/deploy/README.md.

locals {
  host_ip = one(module.app_host[*].public_ip)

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

  # Configuração do host que não é segredo. O deploy lê tudo de /frota/<env>/ e converte o
  # nome (domain -> DOMAIN). Segredos são criados à mão (infra/deploy/README.md).
  host_config = var.enable_app_host ? merge(
    {
      domain            = local.domain
      acme-email        = var.acme_email
      admin-allow-cidrs = join(" ", var.admin_allow_cidrs)
      aws-region        = var.aws_region
      ecr-registry      = module.ecr[0].registry
      ecr-prefix        = module.ecr[0].repository_prefix
      s3-bucket         = module.evidencias.bucket_name
      s3-region         = var.aws_region
    },
    var.enable_rds ? {
      db-host       = module.rds[0].address
      db-port       = tostring(module.rds[0].port)
      db-name       = module.rds[0].db_name
      db-secret-arn = module.rds[0].master_user_secret_arn
    } : {},
  ) : {}
}

module "ecr" {
  source = "../../modules/ecr"
  count  = var.enable_app_host ? 1 : 0

  name         = local.name
  repositories = ["web", "api", "agent"]
}

module "app_host" {
  source = "../../modules/app-host"
  count  = var.enable_app_host ? 1 : 0

  name                     = local.name
  vpc_id                   = module.network.vpc_id
  subnet_id                = module.network.public_subnet_ids[0]
  role_name                = module.app_iam.role_name
  extra_security_group_ids = [module.network.app_security_group_id]
  architecture             = var.app_architecture
  instance_type            = var.app_instance_type
  root_volume_size         = var.app_root_volume_size

  user_data = templatefile("${path.module}/../../../deploy/user-data.sh.tftpl", {
    aws_region      = var.aws_region
    ssm_prefix      = local.ssm_prefix
    repo_url        = var.deploy_repo_url
    repo_ref        = var.deploy_repo_ref
    compose_version = var.docker_compose_version
  })
}

resource "aws_ssm_parameter" "host_config" {
  for_each = toset(keys(local.host_config))

  name        = "${local.ssm_prefix}${each.key}"
  description = "Config do host (nao e segredo), gerada pelo Terraform"
  type        = "String"
  value       = local.host_config[each.key]
}

module "github_deploy" {
  source = "../../modules/github-deploy"
  count  = var.enable_app_host && var.github_repository != null ? 1 : 0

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
