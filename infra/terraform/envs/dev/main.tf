# Ambiente dev: rede mínima, bucket de evidências, Postgres privado e IAM do app.
# Hospedagem (ADR 0006): 1 EC2 com Docker Compose e Caddy (app.tf), imagens no ECR e deploy
# pelo GitHub Actions via SSM.

data "aws_caller_identity" "current" {}

locals {
  name              = "${var.project}-${var.environment}"
  evidencias_bucket = coalesce(var.evidencias_bucket_name, "${local.name}-evidencias-${data.aws_caller_identity.current.account_id}")
  ssm_prefix        = "/${var.project}/${var.environment}/"

  # o host assume a role do app (S3, parâmetros do SSM e segredo do RDS)
  app_role_trusted_services = distinct(concat(
    var.app_role_trusted_services,
    var.enable_app_host ? ["ec2.amazonaws.com"] : [],
  ))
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

module "app_iam" {
  source = "../../modules/iam-app"

  name                 = local.name
  bucket_arn           = module.evidencias.bucket_arn
  create_user          = var.create_app_user
  trusted_services     = local.app_role_trusted_services
  ssm_parameter_prefix = local.ssm_prefix
  secret_arns          = module.rds[*].master_user_secret_arn
}
