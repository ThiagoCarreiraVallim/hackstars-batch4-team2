variable "name" {
  description = "Prefixo dos nomes, ex.: frota-dev."
  type        = string
}

variable "bucket_arn" {
  description = "ARN do bucket de evidências."
  type        = string
}

variable "create_user" {
  description = "Cria o usuário IAM do app (chave de acesso criada à mão, fora do Terraform)."
  type        = bool
  default     = true
}

variable "trusted_services" {
  description = "Serviços AWS que assumem a role do app, ex.: [\"ecs-tasks.amazonaws.com\"]. Vazio = sem role."
  type        = list(string)
  default     = []
}

variable "ssm_parameter_prefix" {
  description = "Prefixo dos parâmetros do app no SSM, ex.: /frota/dev/."
  type        = string

  validation {
    condition     = can(regex("^/[a-z0-9/_-]+/$", var.ssm_parameter_prefix))
    error_message = "ssm_parameter_prefix deve começar e terminar com \"/\", ex.: /frota/dev/."
  }
}

variable "secret_arns" {
  description = "Segredos do Secrets Manager que a role do app pode ler (ex.: o do Postgres)."
  type        = list(string)
  default     = []
}
