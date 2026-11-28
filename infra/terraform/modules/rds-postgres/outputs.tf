output "address" {
  description = "Host do Postgres (só resolve e conecta de dentro da VPC)."
  value       = aws_db_instance.this.address
}

output "port" {
  description = "Porta do Postgres."
  value       = aws_db_instance.this.port
}

output "db_name" {
  description = "Nome do banco."
  value       = aws_db_instance.this.db_name
}

output "master_user_secret_arn" {
  description = "Segredo do Secrets Manager com username e password do usuário mestre."
  value       = aws_db_instance.this.master_user_secret[0].secret_arn
}

output "security_group_id" {
  description = "Grupo de segurança do Postgres."
  value       = aws_security_group.this.id
}
