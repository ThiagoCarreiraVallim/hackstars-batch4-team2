output "vpc_id" {
  description = "ID da VPC."
  value       = aws_vpc.this.id
}

output "public_subnet_ids" {
  description = "Sub-redes públicas (para a hospedagem do app, quando decidida)."
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "Sub-redes privadas, sem saída para a internet (RDS)."
  value       = aws_subnet.private[*].id
}

output "app_security_group_id" {
  description = "Grupo de segurança de quem roda o app; o Postgres aceita conexão dele."
  value       = aws_security_group.app.id
}
