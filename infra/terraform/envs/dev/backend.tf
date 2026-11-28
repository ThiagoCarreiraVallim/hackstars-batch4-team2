# State do Terraform.
#
# Para começar: state local (terraform.tfstate nesta pasta, ignorado pelo git). Serve para
# uma pessoa só. Não compartilhe o arquivo: ele guarda IDs e atributos da infraestrutura.
#
# Com mais de uma pessoa: state remoto num bucket S3 com lock nativo (use_lockfile, sem
# DynamoDB, Terraform >= 1.10). Crie o bucket (infra/terraform/README.md › State remoto),
# descomente o bloco abaixo e rode `terraform init -migrate-state`.
#
# terraform {
#   backend "s3" {
#     bucket       = "frota-tfstate-<account_id>"
#     key          = "envs/dev/terraform.tfstate"
#     region       = "sa-east-1"
#     encrypt      = true
#     use_lockfile = true
#   }
# }
