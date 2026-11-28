#!/bin/bash
# Deploy no host (roda como root, chamado por /usr/local/bin/frota-deploy via SSM).
#   deploy.sh <tag>      monta o .env, puxa as imagens <tag> do ECR e sobe o compose
#   deploy.sh --refresh  só relê o SSM com a última tag (timer diário: senha do RDS gira)
#
# Serviço sem imagem <tag> no ECR (ex.: api antes do primeiro build) fica fora, com aviso.
# Sem RDS (db-host ausente no SSM) liga o Postgres local (perfil db-local).
set -euo pipefail

# shellcheck disable=SC1091
. /etc/frota.env
DIR=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE=/opt/frota/.env
TAG_FILE=/opt/frota/image-tag

if [ "${1:-}" = "--refresh" ]; then
  TAG=$(cat "$TAG_FILE")
else
  TAG=${1:?uso: deploy.sh <tag> | --refresh}
fi

umask 077
"$DIR/scripts/render-env.sh" "$TAG" >"$ENV_FILE.tmp"
mv "$ENV_FILE.tmp" "$ENV_FILE"

# shellcheck disable=SC1090
set -a && . "$ENV_FILE" && set +a

aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$ECR_REGISTRY" >/dev/null

profiles=()
for svc in web api agent; do
  if aws ecr describe-images --region "$AWS_REGION" --repository-name "$ECR_PREFIX/$svc" \
    --image-ids imageTag="$TAG" >/dev/null 2>&1; then
    profiles+=(--profile "$svc")
  else
    echo "deploy: aviso: sem imagem $ECR_PREFIX/$svc:$TAG no ECR, $svc fica fora" >&2
  fi
done
[ -n "${DB_HOST:-}" ] || profiles+=(--profile db-local)

compose=(docker compose --project-name frota --project-directory "$DIR"
  -f "$DIR/docker-compose.prod.yml" --env-file "$ENV_FILE" "${profiles[@]}")

"${compose[@]}" pull --quiet
"${compose[@]}" up -d --remove-orphans --wait --wait-timeout 300
"${compose[@]}" ps

echo "$TAG" >"$TAG_FILE"
docker image prune -af --filter "until=72h" >/dev/null || true
echo "deploy: ok, tag $TAG em https://app.$DOMAIN"
