# Máquina única do MVP (ADR 0006): EC2 em sub-rede pública com Elastic IP, Docker Compose e
# Caddy (HTTPS automático). Sem SSH: acesso e deploy pelo SSM Session Manager / Run Command.
#   - Grupo de segurança próprio só com 80/443 de entrada (HTTP-01 do Let's Encrypt e o app).
#   - A role do app (modules/iam-app) vira instance profile; aqui ganha só o mínimo do host:
#     agente do SSM e pull no ECR. S3 de evidências, parâmetros do SSM e segredo do RDS já
#     vêm da própria role.
#   - IMDSv2 obrigatório; hop limit 2 para os containers usarem a role (S3) via IMDS.

data "aws_partition" "current" {}

# AMI mais recente do Amazon Linux 2023, publicada pela AWS no SSM (sem ID fixo no código).
data "aws_ssm_parameter" "ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-${var.architecture}"
}

resource "aws_security_group" "web" {
  name        = "${var.name}-web"
  description = "Host do app: entrada so 80 e 443 (Caddy)"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-web" }
}

resource "aws_vpc_security_group_ingress_rule" "http" {
  for_each = toset(var.ingress_cidrs)

  security_group_id = aws_security_group.web.id
  description       = "HTTP (redireciona para HTTPS e desafio do Let's Encrypt)"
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

resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.web.id
  description       = "Saida para qualquer destino (ECR, SSM, Let's Encrypt, WhatsApp, LLM)"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = var.role_name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy_attachment" "ecr_pull" {
  role       = var.role_name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
}

resource "aws_iam_instance_profile" "this" {
  name = "${var.name}-app-host"
  path = "/frota/"
  role = var.role_name
}

resource "aws_instance" "this" {
  ami                         = data.aws_ssm_parameter.ami.value
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = concat([aws_security_group.web.id], var.extra_security_group_ids)
  iam_instance_profile        = aws_iam_instance_profile.this.name
  associate_public_ip_address = true # saída para a internet no boot, antes do EIP associar
  user_data                   = var.user_data
  user_data_replace_on_change = false

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size
    encrypted             = true
    delete_on_termination = true
  }

  tags = { Name = "${var.name}-app" }

  # AMI nova não recria a máquina (os volumes do Docker estão nela); troque com replace.
  lifecycle {
    ignore_changes = [ami, user_data]
  }

  depends_on = [aws_iam_role_policy_attachment.ssm_core, aws_iam_role_policy_attachment.ecr_pull]
}

resource "aws_eip" "this" {
  domain   = "vpc"
  instance = aws_instance.this.id

  tags = { Name = "${var.name}-app" }
}
