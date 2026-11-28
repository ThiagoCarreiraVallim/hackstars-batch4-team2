output "ecr_repository_url" {
  description = "Repositório ECR para enviar a imagem (docker push)."
  value       = aws_ecr_repository.this.repository_url
}

output "secret_name" {
  description = "Segredo a preencher à mão (JSON: PRIME_USER, PRIME_PASS, PRIME_CLIENTES, PRIME_CLIENTE_PRECOS)."
  value       = aws_secretsmanager_secret.prime.name
}

output "function_name" {
  description = "Nome da função (vazio até informar image_uri)."
  value       = one(aws_lambda_function.this[*].function_name)
}
