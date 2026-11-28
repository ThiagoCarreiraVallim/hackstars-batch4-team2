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

# --- hospedagem (ADR 0006) -----------------------------------------------------------

output "app_urls" {
  description = "URLs públicas (HTTPS pelo Caddy) do app, da API, do Logto e da Evolution."
  value       = local.urls
}

output "app_domain" {
  description = "Domínio base usado pelo Caddy."
  value       = local.domain
}

output "app_host_ip" {
  description = "Elastic IP do host."
  value       = local.host_ip
}

output "app_host_instance_id" {
  description = "Instância do host: variável DEPLOY_INSTANCE_ID do repo e alvo do SSM."
  value       = one(module.app_host[*].instance_id)
}

output "ecr_registry" {
  description = "Registry do ECR (host)."
  value       = one(module.ecr[*].registry)
}

output "ecr_repository_urls" {
  description = "Repositórios das imagens web, api e agent."
  value       = one(module.ecr[*].repository_urls)
}

output "github_deploy_role_arn" {
  description = "Variável AWS_DEPLOY_ROLE_ARN do repo no GitHub."
  value       = one(module.github_deploy[*].role_arn)
}
