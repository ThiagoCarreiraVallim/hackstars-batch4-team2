#!/bin/bash
# Cria no SSM Parameter Store (SecureString) os segredos internos do host que podem ser
# aleatórios. Roda uma pessoa, no terminal dela, com credenciais da conta (não o CI).
# Idempotente: parâmetro que já existe não é sobrescrito. O valor não aparece na tela.
#   infra/deploy/scripts/criar-segredos.sh [/frota/dev/] [regiao]
#
# Segredos que vêm de fora (Logto, OpenRouter...) são criados à mão: infra/deploy/README.md.
set -euo pipefail

PREFIX=${1:-/frota/dev/}
REGION=${2:-${AWS_REGION:-sa-east-1}}

gerar() { head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n'; }

for name in logto-db-password evolution-api-key evolution-db-password agente-db-password \
  postgres-password logto-cookie-secret api-service-token webhook-token; do
  if aws ssm get-parameter --region "$REGION" --name "$PREFIX$name" >/dev/null 2>&1; then
    echo "já existe: $PREFIX$name"
    continue
  fi
  aws ssm put-parameter --region "$REGION" --name "$PREFIX$name" --type SecureString \
    --value "$(gerar)" >/dev/null
  echo "criado:    $PREFIX$name"
done
