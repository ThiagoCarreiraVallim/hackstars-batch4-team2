variable "zone_name" {
  description = "Zona pública existente no Route 53, ex.: frota.exemplo.com.br."
  type        = string
}

variable "hostnames" {
  description = "Nomes completos que apontam para o host, ex.: [\"app.frota.exemplo.com.br\"]."
  type        = list(string)
}

variable "ip" {
  description = "IPv4 de destino (Elastic IP do host)."
  type        = string
}

variable "ttl" {
  description = "TTL dos registros em segundos."
  type        = number
  default     = 300
}
