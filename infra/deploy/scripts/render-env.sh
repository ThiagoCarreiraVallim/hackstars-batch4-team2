#!/bin/bash
# Monta o .env do docker-compose.prod.yml a partir do SSM Parameter Store e imprime no stdout.
#   render-env.sh <tag-da-imagem>  > /opt/frota/.env
#
# Cada parâmetro em $SSM_PREFIX (ex.: /frota/dev/) vira uma variável: o nome perde o prefixo,
# vai para maiúsculas e "-" ou "/" viram "_" (/frota/dev/logto-db-password -> LOGTO_DB_PASSWORD).
# Config sem segredo vem do Terraform (domain, ecr-registry, s3-bucket, db-*); segredos são
# criados à mão como SecureString (infra/deploy/scripts/criar-segredos.sh).
#
# DATABASE_URL: o parâmetro database-url, se existir; senão monta com o segredo do RDS
# (db-secret-arn, a senha gira a cada 7 dias); sem RDS, aponta para o Postgres local (perfil
# db-local) com postgres-password.
set -euo pipefail

# shellcheck disable=SC1091
. /etc/frota.env
TAG=${1:?uso: render-env.sh <tag-da-imagem>}

declare -A VARS=()

while IFS=$'\t' read -r key value; do
  VARS[$key]=$value
done < <(
  aws ssm get-parameters-by-path --region "$AWS_REGION" --path "$SSM_PREFIX" --recursive \
    --with-decryption --output json --query 'Parameters[].{n:Name,v:Value}' |
    jq -r --arg p "$SSM_PREFIX" \
      '.[] | [(.n | ltrimstr($p) | ascii_upcase | gsub("[-/.]"; "_")), .v] | @tsv'
)

VARS[IMAGE_TAG]=$TAG
VARS[AWS_REGION]=${VARS[AWS_REGION]:-$AWS_REGION}

if [ -z "${VARS[DATABASE_URL]:-}" ]; then
  if [ -n "${VARS[DB_SECRET_ARN]:-}" ]; then
    secret=$(aws secretsmanager get-secret-value --region "$AWS_REGION" \
      --secret-id "${VARS[DB_SECRET_ARN]}" --query SecretString --output text)
    user=$(jq -r '.username | @uri' <<<"$secret")
    pass=$(jq -r '.password | @uri' <<<"$secret")
    VARS[DATABASE_URL]="postgres://$user:$pass@${VARS[DB_HOST]}:${VARS[DB_PORT]}/${VARS[DB_NAME]}?sslmode=require"
  elif [ -n "${VARS[POSTGRES_PASSWORD]:-}" ]; then
    VARS[DATABASE_URL]="postgres://frota:${VARS[POSTGRES_PASSWORD]}@postgres:5432/frota"
  fi
fi

required=(DOMAIN ACME_EMAIL ECR_REGISTRY ECR_PREFIX DATABASE_URL LOGTO_DB_PASSWORD
  EVOLUTION_API_KEY EVOLUTION_DB_PASSWORD AGENTE_DB_PASSWORD)
missing=()
for key in "${required[@]}"; do
  [ -n "${VARS[$key]:-}" ] || missing+=("$key")
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "render-env: faltam parâmetros em $SSM_PREFIX: ${missing[*]}" >&2
  echo "  (crie com infra/deploy/scripts/criar-segredos.sh; DATABASE_URL vem do RDS ou de postgres-password)" >&2
  exit 1
fi

echo "# Gerado por render-env.sh a partir de $SSM_PREFIX. Não edite: rode o deploy de novo."
for key in $(printf '%s\n' "${!VARS[@]}" | sort); do
  value=${VARS[$key]}
  # o .env do compose não tem escape dentro de aspas simples
  if [[ $value == *"'"* || $value == *$'\n'* ]]; then
    echo "render-env: $key tem aspas simples ou quebra de linha, valor não suportado" >&2
    exit 1
  fi
  printf "%s='%s'\n" "$key" "$value"
done
