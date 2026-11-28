output "registry" {
  description = "Host do registry, ex.: 123456789012.dkr.ecr.sa-east-1.amazonaws.com."
  value       = split("/", values(aws_ecr_repository.this)[0].repository_url)[0]
}

output "repository_prefix" {
  description = "Prefixo dos repositórios dentro do registry, ex.: frota-dev."
  value       = var.name
}

output "repository_urls" {
  description = "URL de cada repositório, por nome curto."
  value       = { for k, r in aws_ecr_repository.this : k => r.repository_url }
}

output "repository_arns" {
  description = "ARNs dos repositórios (para a role de deploy do CI)."
  value       = [for r in aws_ecr_repository.this : r.arn]
}
