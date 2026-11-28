# DNS próprio (opcional): registros A numa zona do Route 53 que já existe, apontando para o
# Elastic IP do host. Sem este módulo o app usa o domínio gratuito <ip>.sslip.io (ADR 0006).

data "aws_route53_zone" "this" {
  name         = var.zone_name
  private_zone = false
}

resource "aws_route53_record" "this" {
  for_each = toset(var.hostnames)

  zone_id = data.aws_route53_zone.this.zone_id
  name    = each.value
  type    = "A"
  ttl     = var.ttl
  records = [var.ip]
}
