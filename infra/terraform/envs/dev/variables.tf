# Valores reais em terraform.tfvars (ignorado pelo git); modelo em terraform.tfvars.example.
# Nenhuma variável aqui é segredo.

variable "aws_region" {
  description = "Região AWS."
  type        = string
  default     = "sa-east-1"
}

variable "aws_account_id" {
  description = "Conta AWS esperada. Com valor, o provider recusa credenciais de outra conta."
  type        = string
  default     = null

  validation {
    condition     = var.aws_account_id == null ? true : can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id deve ter 12 dígitos."
  }
}

variable "project" {
  description = "Prefixo dos nomes e tag projeto."
  type        = string
  default     = "frota"
}

variable "environment" {
  description = "Nome do ambiente (tag ambiente e sufixo dos nomes)."
  type        = string
  default     = "dev"
}

variable "simulated_data" {
  description = "Tag simulado: true enquanto o ambiente só tiver dados simulados (seed)."
  type        = bool
  default     = true
}

# --- rede ---------------------------------------------------------------------------

variable "vpc_cidr" {
  description = "CIDR da VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "az_count" {
  description = "Zonas de disponibilidade (2 ou 3)."
  type        = number
  default     = 2
}

# --- evidências (S3) ----------------------------------------------------------------

variable "app_origins" {
  description = "Origens do app que fazem upload direto ao bucket (CORS)."
  type        = list(string)
  default     = ["http://localhost:3000"]
}

variable "evidencias_bucket_name" {
  description = "Nome do bucket. null = frota-dev-evidencias-<account_id>."
  type        = string
  default     = null
}

variable "evidencias_object_lock_enabled" {
  description = "Object Lock (WORM) nas evidências. Só pode ser decidido antes do primeiro apply."
  type        = bool
  default     = true
}

variable "evidencias_object_lock_mode" {
  description = "GOVERNANCE (admin com bypass ainda apaga) ou COMPLIANCE (ninguém apaga até o prazo)."
  type        = string
  default     = "GOVERNANCE"
}

variable "evidencias_object_lock_days" {
  description = "Dias de proteção de cada versão contra exclusão."
  type        = number
  default     = 30
}

variable "evidencias_noncurrent_version_days" {
  description = "Dias até apagar versões substituídas ou excluídas."
  type        = number
  default     = 90
}

variable "evidencias_transition_to_ia_days" {
  description = "Dias até mover para STANDARD_IA. null = não mover."
  type        = number
  default     = 30
}

variable "evidencias_retention_days" {
  description = "Retenção das evidências em dias (LGPD). null = sem prazo."
  type        = number
  default     = null
}

# --- Postgres (RDS) -----------------------------------------------------------------

variable "enable_rds" {
  description = "Cria o Postgres gerenciado. false = só S3 e IAM (sem o maior custo fixo)."
  type        = bool
  default     = true
}

variable "db_instance_class" {
  description = "Classe da instância do RDS."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "Disco inicial em GiB."
  type        = number
  default     = 20
}

variable "db_max_allocated_storage" {
  description = "Limite do crescimento automático do disco em GiB."
  type        = number
  default     = 50
}

variable "db_backup_retention_days" {
  description = "Dias de backup automático."
  type        = number
  default     = 7
}

variable "db_deletion_protection" {
  description = "Proteção contra exclusão do banco. Desligue com um apply antes de um destroy."
  type        = bool
  default     = true
}

# --- IAM do app ---------------------------------------------------------------------

variable "create_app_user" {
  description = "Cria o usuário IAM do app (para dev e para hospedagem fora da AWS)."
  type        = bool
  default     = true
}

variable "app_role_trusted_services" {
  description = "Serviços que assumem a role do app quando ele rodar na AWS, ex.: [\"ecs-tasks.amazonaws.com\"]."
  type        = list(string)
  default     = []
}
