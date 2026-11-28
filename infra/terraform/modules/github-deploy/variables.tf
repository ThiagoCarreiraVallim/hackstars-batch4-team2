variable "name" {
  description = "Prefixo dos nomes, ex.: frota-dev."
  type        = string
}

variable "repository" {
  description = "Repositório do GitHub, ex.: dono/nome."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.repository))
    error_message = "repository deve ter o formato dono/nome."
  }
}

variable "allowed_subjects" {
  description = "Sufixos do claim sub do token do GitHub, ex.: [\"ref:refs/heads/main\", \"environment:dev\"]."
  type        = list(string)
  default     = ["ref:refs/heads/main"]
}

variable "create_oidc_provider" {
  description = "Cria o provider OIDC do GitHub na conta (false se ele já existir)."
  type        = bool
  default     = false
}

variable "ecr_repository_arns" {
  description = "Repositórios do ECR onde o CI publica."
  type        = list(string)
}

variable "instance_arn" {
  description = "Instância que recebe o deploy pelo SSM. null = role só publica imagens."
  type        = string
  default     = null
}
