provider "aws" {
  region = var.aws_region

  # Trava o provider numa conta: com credenciais de outra conta, o plan falha antes de mexer.
  allowed_account_ids = var.aws_account_id == null ? null : [var.aws_account_id]

  default_tags {
    tags = {
      projeto        = var.project
      ambiente       = var.environment
      simulado       = tostring(var.simulated_data)
      gerenciado-por = "terraform"
    }
  }
}
