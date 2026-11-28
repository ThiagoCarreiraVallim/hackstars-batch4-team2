# Como o app usa cada saída: infra/terraform/README.md › Variáveis do app.
# Segredo só em ssh_private_key (sensitive).

output "s3_bucket" {
  description = "S3_BUCKET do app."
  value       = module.evidencias.bucket_name
}

output "s3_region" {
  description = "S3_REGION do app."
  value       = var.aws_region
}

output "app_iam_user_name" {
  description = "Usuário IAM do app (a access key do host é criada em app.tf, create_app_access_key)."
  value       = one(module.app_iam[*].user_name)
}

output "app_role_arn" {
  description = "Role do app na AWS (null enquanto app_role_trusted_services estiver vazio)."
  value       = one(module.app_iam[*].role_arn)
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
  description = "Instância do host."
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

output "app_storage_driver" {
  description = "Onde a API grava as fotos: s3 (access key criada) ou local (volume Docker no host)."
  value       = var.enable_app_host ? local.s3_driver : null
}

output "app_host_ssh_private_key" {
  description = "Chave privada SSH do host: terraform output -raw app_host_ssh_private_key > frota-dev.pem"
  value       = one(module.app_host[*].ssh_private_key)
  sensitive   = true
}

output "app_host_ssh" {
  description = "Comando SSH de manutenção (porta 22 só de admin_allow_cidrs)."
  value       = var.enable_app_host ? "ssh -i frota-dev.pem ec2-user@${local.host_ip}" : null
}

output "rpa_prime_ecr_repository_url" {
  description = "ECR para enviar a imagem do RPA do Prime."
  value       = module.rpa_prime.ecr_repository_url
}

output "rpa_prime_secret_name" {
  description = "Segredo do RPA do Prime (login e empresas) que se preenche à mão."
  value       = module.rpa_prime.secret_name
}
