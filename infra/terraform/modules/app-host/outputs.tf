output "instance_id" {
  description = "ID da instância (alvo do SSM)."
  value       = aws_instance.this.id
}

output "instance_arn" {
  description = "ARN da instância (para a role de deploy do CI)."
  value       = aws_instance.this.arn
}

output "public_ip" {
  description = "Elastic IP do host."
  value       = aws_eip.this.public_ip
}

output "security_group_id" {
  description = "Grupo de segurança 80/443 do host."
  value       = aws_security_group.web.id
}
