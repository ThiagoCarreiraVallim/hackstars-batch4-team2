output "evidencias_policy_arn" {
  description = "Política de acesso às evidências."
  value       = aws_iam_policy.evidencias.arn
}

output "user_name" {
  description = "Usuário IAM do app, ou null."
  value       = one(aws_iam_user.app[*].name)
}

output "role_arn" {
  description = "Role do app na AWS, ou null."
  value       = one(aws_iam_role.app[*].arn)
}

output "role_name" {
  description = "Nome da role do app na AWS, ou null."
  value       = one(aws_iam_role.app[*].name)
}
