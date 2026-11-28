variable "name" {
  description = "Identificador da instância e prefixo dos nomes, ex.: frota-dev."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{0,62}$", var.name))
    error_message = "name: começa com letra; só minúsculas, números e hífen; até 63 caracteres."
  }
}

variable "vpc_id" {
  description = "VPC do banco."
  type        = string
}

variable "subnet_ids" {
  description = "Sub-redes privadas, em pelo menos 2 zonas de disponibilidade."
  type        = list(string)

  validation {
    condition     = length(var.subnet_ids) >= 2
    error_message = "O RDS exige pelo menos 2 sub-redes em zonas diferentes."
  }
}

variable "allowed_security_group_ids" {
  description = "Grupos de segurança que podem conectar na 5432, por nome: { app = \"sg-...\" }."
  type        = map(string)
  default     = {}
}

variable "engine_version" {
  description = "Versão do Postgres. Só a major acompanha as minors automaticamente (mesma do docker-compose)."
  type        = string
  default     = "17"
}

variable "instance_class" {
  description = "Classe da instância. db.t4g.micro é a menor (Graviton)."
  type        = string
  default     = "db.t4g.micro"
}

variable "allocated_storage" {
  description = "Disco inicial em GiB (gp3, mínimo 20)."
  type        = number
  default     = 20

  validation {
    condition     = var.allocated_storage >= 20
    error_message = "gp3 exige pelo menos 20 GiB."
  }
}

variable "max_allocated_storage" {
  description = "Limite do crescimento automático do disco em GiB."
  type        = number
  default     = 50
}

variable "db_name" {
  description = "Banco criado na instância."
  type        = string
  default     = "frota"
}

variable "master_username" {
  description = "Usuário mestre. A senha fica no Secrets Manager, gerada pelo RDS."
  type        = string
  default     = "frota_admin"
}

variable "multi_az" {
  description = "Réplica em outra zona (dobra o custo). Desligado em dev."
  type        = bool
  default     = false
}

variable "backup_retention_days" {
  description = "Dias de backup automático (1 a 35)."
  type        = number
  default     = 7

  validation {
    condition     = var.backup_retention_days >= 1 && var.backup_retention_days <= 35
    error_message = "backup_retention_days deve estar entre 1 e 35."
  }
}

variable "deletion_protection" {
  description = "Impede apagar a instância. Desligue com um apply antes de um destroy."
  type        = bool
  default     = true
}

variable "apply_immediately" {
  description = "Aplica mudanças na hora em vez de esperar a janela de manutenção."
  type        = bool
  default     = false
}
