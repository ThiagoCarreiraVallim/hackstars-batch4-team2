# Postgres gerenciado (RDS), pequeno e privado.
#   - Sem IP público, em sub-redes privadas; entrada 5432 só dos grupos permitidos.
#   - Senha do usuário mestre gerada e guardada pelo próprio RDS no Secrets Manager: não
#     passa pelo Terraform nem pelo state. O RDS gira a senha a cada 7 dias (padrão da AWS),
#     então o app deve ler o segredo em vez de copiar a senha para um .env.
#   - Criptografado, backups diários, snapshot final ao apagar, proteção contra exclusão.

resource "aws_db_subnet_group" "this" {
  name        = var.name
  description = "Sub-redes privadas do Postgres ${var.name}"
  subnet_ids  = var.subnet_ids
}

resource "aws_security_group" "this" {
  name        = "${var.name}-postgres"
  description = "Postgres: entrada 5432 so dos grupos permitidos"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-postgres" }
}

resource "aws_vpc_security_group_ingress_rule" "postgres" {
  for_each = var.allowed_security_group_ids

  security_group_id            = aws_security_group.this.id
  description                  = "Postgres a partir de ${each.key}"
  referenced_security_group_id = each.value
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_db_instance" "this" {
  identifier     = var.name
  engine         = "postgres"
  engine_version = var.engine_version
  instance_class = var.instance_class

  storage_type          = "gp3"
  allocated_storage     = var.allocated_storage
  max_allocated_storage = var.max_allocated_storage
  storage_encrypted     = true

  db_name                     = var.db_name
  username                    = var.master_username
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.this.id]
  publicly_accessible    = false
  multi_az               = var.multi_az

  # 02:00-03:00 e domingo 03:30-04:30 no horário de Mato Grosso (UTC-4)
  backup_window              = "06:00-07:00"
  maintenance_window         = "sun:07:30-sun:08:30"
  backup_retention_period    = var.backup_retention_days
  copy_tags_to_snapshot      = true
  auto_minor_version_upgrade = true
  apply_immediately          = var.apply_immediately

  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.name}-final"
}
