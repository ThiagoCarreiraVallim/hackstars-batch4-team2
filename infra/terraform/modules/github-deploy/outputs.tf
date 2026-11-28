output "role_arn" {
  description = "Role para o aws-actions/configure-aws-credentials (variável AWS_DEPLOY_ROLE_ARN do repo)."
  value       = aws_iam_role.this.arn
}
