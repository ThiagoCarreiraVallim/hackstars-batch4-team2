# Valores reais em terraform.tfvars (ignorado pelo git); modelo em terraform.tfvars.example.
# Segredo só em openrouter_api_key (sensitive): no terraform.tfvars local ou em TF_VAR_.

variable "aws_region" {
  description = "Região AWS."
  type        = string
  default     = "sa-east-1"
}

variable "aws_account_id" {
  description = "Conta AWS esperada. Com valor, o provider recusa credenciais de outra conta."
  type        = string
  default     = null

  validation {
    condition     = var.aws_account_id == null ? true : can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id deve ter 12 dígitos."
  }
}

variable "project" {
  description = "Prefixo dos nomes e tag projeto."
  type        = string
  default     = "frota"
}

variable "environment" {
  description = "Nome do ambiente (tag ambiente e sufixo dos nomes)."
  type        = string
  default     = "dev"
}

variable "simulated_data" {
  description = "Tag simulado: true enquanto o ambiente só tiver dados simulados (seed)."
  type        = bool
  default     = true
}

# --- rede ---------------------------------------------------------------------------

variable "vpc_cidr" {
  description = "CIDR da VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "az_count" {
  description = "Zonas de disponibilidade (2 ou 3)."
  type        = number
  default     = 2
}

# --- evidências (S3) ----------------------------------------------------------------

variable "app_origins" {
  description = "Origens do app que fazem upload direto ao bucket (CORS)."
  type        = list(string)
  default     = ["http://localhost:3000"]
}

variable "evidencias_bucket_name" {
  description = "Nome do bucket. null = frota-dev-evidencias-<account_id>."
  type        = string
  default     = null
}

variable "evidencias_object_lock_enabled" {
  description = "Object Lock (WORM) nas evidências. Só pode ser decidido antes do primeiro apply."
  type        = bool
  default     = true
}

variable "evidencias_object_lock_mode" {
  description = "GOVERNANCE (admin com bypass ainda apaga) ou COMPLIANCE (ninguém apaga até o prazo)."
  type        = string
  default     = "GOVERNANCE"
}

variable "evidencias_object_lock_days" {
  description = "Dias de proteção de cada versão contra exclusão."
  type        = number
  default     = 30
}

variable "evidencias_noncurrent_version_days" {
  description = "Dias até apagar versões substituídas ou excluídas."
  type        = number
  default     = 90
}

variable "evidencias_transition_to_ia_days" {
  description = "Dias até mover para STANDARD_IA. null = não mover."
  type        = number
  default     = 30
}

variable "evidencias_retention_days" {
  description = "Retenção das evidências em dias (LGPD). null = sem prazo."
  type        = number
  default     = null
}

# --- Postgres (RDS) -----------------------------------------------------------------

variable "enable_rds" {
  description = "Cria o Postgres gerenciado. false (padrão) = Postgres em container no host, mais barato."
  type        = bool
  default     = false
}

variable "db_instance_class" {
  description = "Classe da instância do RDS."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "Disco inicial em GiB."
  type        = number
  default     = 20
}

variable "db_max_allocated_storage" {
  description = "Limite do crescimento automático do disco em GiB."
  type        = number
  default     = 50
}

variable "db_backup_retention_days" {
  description = "Dias de backup automático."
  type        = number
  default     = 7
}

variable "db_deletion_protection" {
  description = "Proteção contra exclusão do banco. Desligue com um apply antes de um destroy."
  type        = bool
  default     = true
}

# --- IAM do app ---------------------------------------------------------------------

variable "create_app_user" {
  description = "Cria o usuário IAM do app e a política do bucket. false (padrão): a conta do hackathon nega as leituras do IAM (GetUser, GetPolicy) que o Terraform faz depois de criar."
  type        = bool
  default     = false
}

variable "app_role_trusted_services" {
  description = "Serviços que assumem a role do app quando ele rodar na AWS, ex.: [\"ecs-tasks.amazonaws.com\"]."
  type        = list(string)
  default     = []
}

# --- hospedagem (ADR 0006, app.tf) ---------------------------------------------------

variable "enable_app_host" {
  description = "Cria o host EC2 (Docker Compose + Caddy), que builda as imagens a partir da main."
  type        = bool
  default     = true
}

variable "app_architecture" {
  description = "Arquitetura do host e das imagens: arm64 (t4g, mais barato) ou x86_64 (t3)."
  type        = string
  default     = "arm64"
}

variable "app_instance_type" {
  description = "Tipo da instância do host (t4g.medium = 2 vCPU, 4 GiB)."
  type        = string
  default     = "t4g.medium"
}

variable "app_root_volume_size" {
  description = "Disco do host em GiB."
  type        = number
  default     = 30
}

variable "domain" {
  description = "Domínio base (app.<domain>, api.<domain>...). null = <ip-com-tracos>.sslip.io, gratuito."
  type        = string
  default     = null
}

variable "acme_email" {
  description = "E-mail da conta ACME (Let's Encrypt) usada pelo Caddy. Obrigatório com o host."
  type        = string
  default     = null

  validation {
    condition     = !var.enable_app_host || can(regex("^[^@ ]+@[^@ ]+\\.[^@ ]+$", var.acme_email))
    error_message = "Defina acme_email (e-mail válido) quando enable_app_host = true."
  }
}

variable "admin_allow_cidrs" {
  description = "Origens que acessam o console do Logto (auth-admin) e a Evolution (wa). Padrão: todas."
  type        = list(string)
  default     = ["0.0.0.0/0", "::/0"]
}

variable "route53_zone_name" {
  description = "Zona do Route 53 para criar os registros A (com domain dentro dela). null = sem DNS próprio."
  type        = string
  default     = null
}

variable "enable_ecr" {
  description = "Cria os repositórios do ECR (web, api, agent). Opcional: o host builda as imagens."
  type        = bool
  default     = false
}

variable "github_repository" {
  description = "Repositório do GitHub com role OIDC de deploy (dono/nome). null = sem role (precisa de enable_ecr e de OIDC na conta)."
  type        = string
  default     = null
}

variable "create_github_oidc_provider" {
  description = "Cria o provider OIDC do GitHub (false se a conta já tiver um)."
  type        = bool
  default     = false
}

variable "deploy_repo_url" {
  description = "Repositório clonado no host (compose, Caddyfile e scripts de infra/deploy)."
  type        = string
  default     = "https://github.com/ThiagoCarreiraVallim/hackstars-batch4-team2.git"
}

variable "deploy_repo_ref" {
  description = "Branch que o host clona, builda e acompanha (deploy a cada mudança, timer de 2 min)."
  type        = string
  default     = "main"
}

variable "docker_compose_version" {
  description = "Versão do plugin docker compose instalada no host."
  type        = string
  default     = "2.40.3"
}

variable "deploy_poll_interval" {
  description = "Intervalo do timer do host que faz git fetch e, se a branch mudou, rebuild + up."
  type        = string
  default     = "2min"
}

variable "swap_size_mb" {
  description = "Swap do host em MiB (folga para o build do Next numa t4g.medium)."
  type        = number
  default     = 4096
}

variable "seed_simulado" {
  description = "O one-shot migrate grava os dados simulados da demo a cada deploy (idempotente)."
  type        = bool
  default     = true
}

variable "create_app_access_key" {
  description = "Com create_app_user, cria a access key do usuário do app para o S3 das fotos."
  type        = bool
  default     = true
}

variable "s3_access_key_id" {
  description = "Access key criada fora do Terraform (console) com acesso ao bucket. Vazia e sem create_app_user = STORAGE_DRIVER=local num volume Docker."
  type        = string
  default     = ""
  sensitive   = true
}

variable "s3_secret_access_key" {
  description = "Segredo da s3_access_key_id."
  type        = string
  default     = ""
  sensitive   = true
}

variable "openrouter_api_key" {
  description = "Chave do OpenRouter do agente de WhatsApp. Vazia = o agente sobe sem LLM."
  type        = string
  default     = ""
  sensitive   = true
}

variable "rpa_prime_image_uri" {
  description = "Imagem do RPA do Prime no ECR (repositório:tag). Null = cria só o ECR e o segredo."
  type        = string
  default     = null
}
