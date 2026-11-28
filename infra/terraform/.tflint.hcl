# tflint --init && tflint --chdir=envs/dev   (a partir de infra/terraform)
config {
  # inspeciona também os módulos locais chamados pelo ambiente
  call_module_type = "local"
}

plugin "terraform" {
  enabled = true
  preset  = "recommended"
}

# Regras da AWS (tipo de instância inválido, versão de engine etc.), sem chamar a API.
plugin "aws" {
  enabled = true
  version = "0.50.0"
  source  = "github.com/terraform-linters/tflint-ruleset-aws"
}
