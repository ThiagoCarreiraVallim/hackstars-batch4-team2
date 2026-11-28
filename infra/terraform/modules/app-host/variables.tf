variable "name" {
  description = "Prefixo dos nomes, ex.: frota-dev."
  type        = string
}

variable "vpc_id" {
  description = "VPC do host."
  type        = string
}

variable "subnet_id" {
  description = "Sub-rede pública do host."
  type        = string
}

variable "ssh_allow_cidrs" {
  description = "Origens (IPv4 ou IPv6) liberadas na porta 22 (SSH de manutenção)."
  type        = list(string)
  default     = []
}

variable "extra_security_group_ids" {
  description = "Grupos extras do host, ex.: o grupo do app que o RDS aceita."
  type        = list(string)
  default     = []
}

variable "ingress_cidrs" {
  description = "Origens IPv4 liberadas em 80/443."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "architecture" {
  description = "Arquitetura da AMI: arm64 (Graviton, t4g) ou x86_64 (t3)."
  type        = string
  default     = "arm64"

  validation {
    condition     = contains(["arm64", "x86_64"], var.architecture)
    error_message = "architecture deve ser arm64 ou x86_64."
  }
}

variable "instance_type" {
  description = "Tipo da instância; precisa bater com a arquitetura (t4g = arm64)."
  type        = string
  default     = "t4g.medium"
}

variable "root_volume_size" {
  description = "Disco em GiB (imagens Docker e volumes dos bancos internos)."
  type        = number
  default     = 30

  validation {
    condition     = var.root_volume_size >= 20
    error_message = "root_volume_size deve ser pelo menos 20 GiB."
  }
}

variable "user_data" {
  description = "Script de primeiro boot (instala Docker e prepara o deploy)."
  type        = string
}

variable "eip_allocation_id" {
  description = "Elastic IP (allocation id) associado à instância."
  type        = string
}