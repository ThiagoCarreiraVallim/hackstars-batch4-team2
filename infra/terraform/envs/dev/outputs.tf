# Como o app usa cada saída: infra/terraform/README.md › Variáveis do app.
# Nenhuma saída contém segredo.

output "s3_bucket" {
  description = "S3_BUCKET do app."
  value       = module.evidencias.bucket_name
}

output "s3_region" {
  description = "S3_REGION do app."
  value       = var.aws_region
}

output "app_iam_user_name" {
  description = "Usuário IAM do app: crie a chave de acesso à mão (S3_ACCESS_KEY_ID e S3_SECRET_ACCESS_KEY)."
  value       = module.app_iam.user_name
}

output "app_role_arn" {
  description = "Role do app na AWS (null enquanto app_role_trusted_services estiver vazio)."
  value       = module.app_iam.role_arn
}

output "ssm_parameter_prefix" {
  description = "Prefixo dos segredos do app no SSM Parameter Store."
  value       = local.ssm_prefix
}

output "database_host" {
  description = "Host do Postgres (privado: só conecta de dentro da VPC)."
  value       = one(module.rds[*].address)
}

output "database_port" {
  description = "Porta do Postgres."
  value       = one(module.rds[*].port)
}

output "database_name" {
  description = "Nome do banco."
  value       = one(module.rds[*].db_name)
}

output "database_secret_arn" {
  description = "Segredo com usuário e senha do Postgres (gerado pelo RDS, gira a cada 7 dias)."
  value       = one(module.rds[*].master_user_secret_arn)
}

output "database_url_template" {
  description = "Modelo do DATABASE_URL; usuário e senha vêm do segredo (senha com URL encoding)."
  value       = one([for db in module.rds : "postgres://<usuario>:<senha>@${db.address}:${db.port}/${db.db_name}?sslmode=require"])
}

output "vpc_id" {
  description = "VPC (para a hospedagem, quando decidida)."
  value       = module.network.vpc_id
}

output "public_subnet_ids" {
  description = "Sub-redes públicas."
  value       = module.network.public_subnet_ids
}

output "private_subnet_ids" {
  description = "Sub-redes privadas."
  value       = module.network.private_subnet_ids
}

output "app_security_group_id" {
  description = "Grupo de segurança de quem roda o app (único com acesso ao Postgres)."
  value       = module.network.app_security_group_id
}
