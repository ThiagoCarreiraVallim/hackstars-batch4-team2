variable "bucket_name" {
  description = "Nome global do bucket (minúsculas, números e hífen)."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", var.bucket_name))
    error_message = "bucket_name: 3 a 63 caracteres, só minúsculas, números e hífen."
  }
}

variable "cors_allowed_origins" {
  description = "Origens do app que fazem upload direto, ex.: [\"http://localhost:3000\"]. Vazio = sem CORS."
  type        = list(string)
  default     = []
}

variable "kms_key_arn" {
  description = "Chave KMS própria para criptografia. null = SSE-S3 (AES256, sem custo de KMS)."
  type        = string
  default     = null
}

variable "object_lock_enabled" {
  description = "Liga o Object Lock (WORM). Só pode ser decidido na criação do bucket."
  type        = bool
  default     = true
}

variable "object_lock_mode" {
  description = "GOVERNANCE: quem tem s3:BypassGovernanceRetention ainda apaga. COMPLIANCE: ninguém apaga, nem a conta root, até o prazo acabar."
  type        = string
  default     = "GOVERNANCE"

  validation {
    condition     = contains(["GOVERNANCE", "COMPLIANCE"], var.object_lock_mode)
    error_message = "object_lock_mode deve ser GOVERNANCE ou COMPLIANCE."
  }
}

variable "object_lock_days" {
  description = "Dias em que cada versão de objeto fica protegida contra exclusão."
  type        = number
  default     = 30

  validation {
    condition     = var.object_lock_days >= 1
    error_message = "object_lock_days deve ser pelo menos 1."
  }
}

variable "noncurrent_version_days" {
  description = "Dias até apagar versões substituídas ou excluídas."
  type        = number
  default     = 90

  validation {
    condition     = var.noncurrent_version_days >= 1
    error_message = "noncurrent_version_days deve ser pelo menos 1."
  }
}

variable "transition_to_ia_days" {
  description = "Dias até mover para STANDARD_IA (mínimo 30). null = não mover."
  type        = number
  default     = 30

  validation {
    condition     = var.transition_to_ia_days == null ? true : var.transition_to_ia_days >= 30
    error_message = "transition_to_ia_days deve ser null ou pelo menos 30."
  }
}

variable "retention_days" {
  description = "Retenção das evidências em dias (LGPD). null = guardar sem prazo."
  type        = number
  default     = null

  validation {
    condition     = var.retention_days == null ? true : var.retention_days >= 1
    error_message = "retention_days deve ser null ou pelo menos 1."
  }
}

variable "temporary_prefix" {
  description = "Prefixo dos arquivos temporários do agente (relatórios e gráficos, #102)."
  type        = string
  default     = "relatorios/"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9_-]*/$", var.temporary_prefix))
    error_message = "temporary_prefix: minúsculas, números, _ ou -, terminando em /."
  }
}

variable "temporary_expiration_days" {
  description = "Dias até apagar os arquivos de temporary_prefix. null = não apagar."
  type        = number
  default     = 7

  validation {
    condition     = var.temporary_expiration_days == null ? true : var.temporary_expiration_days >= 1
    error_message = "temporary_expiration_days deve ser null ou pelo menos 1."
  }
}
