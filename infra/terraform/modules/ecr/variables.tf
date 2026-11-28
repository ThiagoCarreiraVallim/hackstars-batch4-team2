variable "name" {
  description = "Prefixo dos repositórios, ex.: frota-dev (vira frota-dev/web)."
  type        = string
}

variable "repositories" {
  description = "Nomes curtos dos repositórios, ex.: [\"web\", \"api\", \"agent\"]."
  type        = list(string)
  default     = ["web", "api", "agent"]
}

variable "keep_images" {
  description = "Quantas imagens guardar por repositório (as mais antigas expiram)."
  type        = number
  default     = 15

  validation {
    condition     = var.keep_images >= 2
    error_message = "keep_images deve ser pelo menos 2 (a atual e a anterior, para voltar)."
  }
}

variable "force_delete" {
  description = "Permite apagar o repositório com imagens dentro (destroy em dev)."
  type        = bool
  default     = true
}
