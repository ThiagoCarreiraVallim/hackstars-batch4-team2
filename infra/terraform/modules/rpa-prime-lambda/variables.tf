variable "name" {
  description = "Prefixo dos nomes, ex.: frota-dev."
  type        = string
}

variable "bucket_arn" {
  description = "ARN do bucket onde as coletas são gravadas."
  type        = string
}

variable "bucket_name" {
  description = "Nome do bucket (variável S3_BUCKET da função)."
  type        = string
}

variable "image_uri" {
  description = "URI da imagem no ECR (repositório + tag). Null = só cria o ECR e o segredo; envie a imagem e aplique de novo."
  type        = string
  default     = null
}

variable "s3_prefix" {
  description = "Prefixo do bucket onde a função pode gravar."
  type        = string
  default     = "dados_prime/"
}

variable "memory_mb" {
  description = "Memória da função. O Chromium precisa de pelo menos 2 GB."
  type        = number
  default     = 2048
}

variable "timeout_seconds" {
  description = "Tempo máximo da função (limite do Lambda: 900)."
  type        = number
  default     = 900

  validation {
    condition     = var.timeout_seconds >= 60 && var.timeout_seconds <= 900
    error_message = "timeout_seconds deve ficar entre 60 e 900."
  }
}

variable "log_retention_days" {
  description = "Dias de retenção dos logs."
  type        = number
  default     = 30
}

variable "schedule_timezone" {
  description = "Fuso dos horários dos agendamentos."
  type        = string
  default     = "America/Sao_Paulo"
}

variable "schedules" {
  description = "Agendamentos: nome => { cron (formato EventBridge), coleta (veiculos ou precos_rede) }."
  type = map(object({
    cron   = string
    coleta = string
  }))
  default = {
    veiculos-0500    = { cron = "cron(0 5 * * ? *)", coleta = "veiculos" }
    precos-rede-0515 = { cron = "cron(15 5 * * ? *)", coleta = "precos_rede" }
    precos-rede-1000 = { cron = "cron(0 10 * * ? *)", coleta = "precos_rede" }
    precos-rede-1600 = { cron = "cron(0 16 * * ? *)", coleta = "precos_rede" }
  }

  validation {
    condition     = alltrue([for s in var.schedules : contains(["veiculos", "precos_rede"], s.coleta)])
    error_message = "coleta deve ser veiculos ou precos_rede."
  }
}

variable "schedules_enabled" {
  description = "Liga ou desliga os agendamentos sem apagar a função."
  type        = bool
  default     = true
}
