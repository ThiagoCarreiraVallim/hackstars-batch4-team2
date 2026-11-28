output "fqdns" {
  description = "Registros criados."
  value       = [for r in aws_route53_record.this : r.fqdn]
}
