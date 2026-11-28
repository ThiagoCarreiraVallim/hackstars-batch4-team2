variable "name" {
  description = "Prefixo dos nomes, ex.: frota-dev."
  type        = string
}

variable "cidr_block" {
  description = "CIDR IPv4 da VPC. As sub-redes são /24 dentro dele."
  type        = string
  default     = "10.40.0.0/16"

  validation {
    condition     = can(cidrhost(var.cidr_block, 0))
    error_message = "cidr_block precisa ser um CIDR IPv4 válido, ex.: 10.40.0.0/16."
  }
}

variable "az_count" {
  description = "Quantidade de zonas de disponibilidade. O RDS exige pelo menos 2."
  type        = number
  default     = 2

  validation {
    condition     = var.az_count >= 2 && var.az_count <= 3
    error_message = "az_count deve ser 2 ou 3."
  }
}
