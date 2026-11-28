# ADR 0004 · Infra de nuvem com Terraform na AWS

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

O time decidiu guardar as evidências (fotos, PDFs) num bucket S3 (ADR 0001), então a nuvem é
a AWS. Precisamos criar o bucket, o acesso do app e um Postgres gerenciado de forma
reproduzível e revisável em PR, sem travar a escolha do backend nem do deploy (ADR 0002).

## Decisão

- **Terraform** em `infra/terraform`, provider `hashicorp/aws` 6.x fixado no
  `.terraform.lock.hcl`; região padrão `sa-east-1`.
- **Um módulo pequeno por recurso** (`network`, `s3-evidencias`, `rds-postgres`, `iam-app`);
  cada ambiente em `envs/<env>` só compõe módulos. Só `dev` existe por enquanto.
- **State:** local para começar; S3 com lock nativo (`use_lockfile`, sem DynamoDB) quando mais
  de uma pessoa aplicar.
- **Segredos fora do Terraform:** senha do RDS gerada e guardada pelo RDS no Secrets Manager;
  chave de acesso do usuário IAM criada à mão; segredos do app no SSM Parameter Store.
- **Integridade das evidências (R5):** versionamento + Object Lock + app sem permissão de
  apagar, além do SHA-256 no banco.
- **Sem NAT Gateway** e RDS sem acesso público.
- **Hospedagem do Logto e do Next fica de fora** até o ADR 0002 ser decidido; entra depois como
  módulo opcional desligado por padrão.
- **Quem aplica:** uma pessoa. CI e agentes de IA rodam só `fmt`, `validate`, `tflint` e
  `plan`.

## Consequências

- Custo fixo em dev quase todo do RDS (`enable_rds = false` zera esse custo).
- O RDS não é alcançável do notebook; migração e seed nele dependem da hospedagem ou de um
  bastion (pendente).
- Object Lock só é escolhido na criação do bucket; trocar depois exige bucket novo.
- Valores aproximados de custo e os passos de apply estão em `infra/terraform/README.md`.
