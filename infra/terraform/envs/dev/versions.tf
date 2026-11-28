# Versões fixadas. A versão exata do provider fica no .terraform.lock.hcl (versionado).
terraform {
  required_version = ">= 1.10.0, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.74"
    }
  }
}
