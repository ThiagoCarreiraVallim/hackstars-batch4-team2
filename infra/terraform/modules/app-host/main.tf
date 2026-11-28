# Máquina única do MVP (ADR 0006): EC2 em sub-rede pública com Elastic IP, Docker Compose e
# Caddy (HTTPS automático). Feito para uma conta restrita (sem SSM e sem instance profile):
#   - Grupo de segurança próprio com 80/443 do mundo e 22 (SSH) só de ssh_allow_cidrs.
#   - Acesso de manutenção por SSH com a chave gerada aqui (tls_private_key; a privada fica
#     no state e num output sensível). Sem role na instância: credencial de S3 vai no .env.
#   - IMDSv2 obrigatório.

# AMI mais recente do Amazon Linux 2023 publicada pela Amazon (sem o parâmetro público do SSM).
data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-kernel-*-${var.architecture}"]
  }

  filter {
    name   = "architecture"
    values = [var.architecture]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "tls_private_key" "ssh" {
  algorithm = "ED25519"
}

resource "aws_key_pair" "this" {
  key_name   = "${var.name}-app-host"
  public_key = tls_private_key.ssh.public_key_openssh
}
resource "aws_security_group" "web" {
  name        = "${var.name}-web"
  description = "Host do app: 80 e 443 (Caddy) e SSH dos admins"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-web" }
}

resource "aws_vpc_security_group_ingress_rule" "http" {
  for_each = toset(var.ingress_cidrs)

  security_group_id = aws_security_group.web.id
  description       = "HTTP (redireciona para HTTPS e desafio ACME do Lets Encrypt)"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  for_each = toset(var.ingress_cidrs)

  security_group_id = aws_security_group.web.id
  description       = "HTTPS"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "http3" {
  for_each = toset(var.ingress_cidrs)

  security_group_id = aws_security_group.web.id
  description       = "HTTP/3 (QUIC)"
  ip_protocol       = "udp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  for_each = toset(var.ssh_allow_cidrs)

  security_group_id = aws_security_group.web.id
  description       = "SSH de manutencao (chave do tls_private_key)"
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
  cidr_ipv4         = strcontains(each.value, ":") ? null : each.value
  cidr_ipv6         = strcontains(each.value, ":") ? each.value : null
}

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.web.id
  description       = "Saida para qualquer destino (GitHub, registries, Lets Encrypt, WhatsApp, LLM, S3)"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_instance" "this" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = concat([aws_security_group.web.id], var.extra_security_group_ids)
  key_name                    = aws_key_pair.this.key_name
  associate_public_ip_address = true # saída para a internet no boot, antes do EIP associar
  user_data                   = var.user_data
  user_data_replace_on_change = false

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size
    encrypted             = true
    delete_on_termination = true
  }

  tags = { Name = "${var.name}-app" }

  # AMI ou user-data (segredos) novos não recriam a máquina (os volumes do Docker estão nela).
  # Para aplicar um user-data novo: terraform apply -replace=module.app_host[0].aws_instance.this
  lifecycle {
    ignore_changes = [ami, user_data]
  }

}

# O Elastic IP é alocado fora do módulo (envs/dev/app.tf), antes da instância: o domínio
# <ip>.sslip.io entra no user-data sem ciclo.
resource "aws_eip_association" "this" {
  allocation_id = var.eip_allocation_id
  instance_id   = aws_instance.this.id
}
