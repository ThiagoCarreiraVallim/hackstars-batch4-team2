output "instance_id" {
  description = "ID da instância."
  value       = aws_instance.this.id
}

output "instance_arn" {
  description = "ARN da instância (para a role de deploy do CI)."
  value       = aws_instance.this.arn
}


output "security_group_id" {
  description = "Grupo de segurança 80/443 do host."
  value       = aws_security_group.web.id
}

output "ami_id" {
  description = "AMI do Amazon Linux 2023 usada no host."
  value       = data.aws_ami.al2023.id
}

output "ssh_private_key" {
  description = "Chave privada SSH do host (ec2-user). Segredo: só em output sensível."
  value       = tls_private_key.ssh.private_key_openssh
  sensitive   = true
}