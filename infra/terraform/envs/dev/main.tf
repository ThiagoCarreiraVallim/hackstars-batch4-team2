# Ambiente dev: rede mínima, bucket de evidências, Postgres privado e IAM do app.
# Hospedagem (ADR 0006): 1 EC2 com Docker Compose e Caddy (app.tf), que clona a main,
# builda as imagens e se atualiza sozinho (sem ECR nem SSM).

data "aws_caller_identity" "current" {}

locals {
  name              = "${var.project}-${var.environment}"
  evidencias_bucket = coalesce(var.evidencias_bucket_name, "${local.name}-evidencias-${data.aws_caller_identity.current.account_id}")
  ssm_prefix        = "/${var.project}/${var.environment}/"

  # o host não tem role (conta sem instance profile): usa a access key do usuário do app
  app_role_trusted_services = var.app_role_trusted_services
}

module "network" {
  source = "../../modules/network"

  name       = local.name
  cidr_block = var.vpc_cidr
  az_count   = var.az_count
}

module "evidencias" {
  source = "../../modules/s3-evidencias"

  bucket_name             = local.evidencias_bucket
  cors_allowed_origins    = local.app_origins
  object_lock_enabled     = var.evidencias_object_lock_enabled
  object_lock_mode        = var.evidencias_object_lock_mode
  object_lock_days        = var.evidencias_object_lock_days
  noncurrent_version_days = var.evidencias_noncurrent_version_days
  transition_to_ia_days   = var.evidencias_transition_to_ia_days
  retention_days          = var.evidencias_retention_days
}

module "rds" {
  source = "../../modules/rds-postgres"
  count  = var.enable_rds ? 1 : 0

  name                       = local.name
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.private_subnet_ids
  allowed_security_group_ids = { app = module.network.app_security_group_id }
  instance_class             = var.db_instance_class
  allocated_storage          = var.db_allocated_storage
  max_allocated_storage      = var.db_max_allocated_storage
  backup_retention_days      = var.db_backup_retention_days
  deletion_protection        = var.db_deletion_protection
  apply_immediately          = true
}

# IAM do app só quando pedido: na conta do hackathon o Terraform cria, mas não consegue ler
# (GetUser, GetPolicy negados) e o apply falha.
module "app_iam" {
  source = "../../modules/iam-app"
  count  = var.create_app_user || length(local.app_role_trusted_services) > 0 ? 1 : 0

  name                 = local.name
  bucket_arn           = module.evidencias.bucket_arn
  create_user          = var.create_app_user
  trusted_services     = local.app_role_trusted_services
  ssm_parameter_prefix = local.ssm_prefix
  secret_arns          = module.rds[*].master_user_secret_arn
}

# RPA de coleta do Prime (Lambda com Chromium). Sem rpa_prime_image_uri só cria ECR e segredo.
module "rpa_prime" {
  source = "../../modules/rpa-prime-lambda"

  name        = local.name
  bucket_arn  = module.evidencias.bucket_arn
  bucket_name = module.evidencias.bucket_name
  image_uri   = var.rpa_prime_image_uri
}
