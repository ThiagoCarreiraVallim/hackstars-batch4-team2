#!/bin/bash
# Deploy no host (root). Chamado por /usr/local/bin/frota-deploy (timer frota-deploy, a cada
# poucos minutos, só quando a branch muda), já com o repo no commit a subir.
#   deploy.sh [tag]   builda api, web e agent no host, sobe o compose e espera os healthchecks
#
# Ambiente: /opt/frota/.env (Terraform, user-data) e, por cima, /opt/frota/.env.local
# (ajustes à mão por SSH, ex.: LOGTO_APP_ID depois do bootstrap). O one-shot migrate aplica
# as migrações (e o seed, com SEED_SIMULADO=1) antes da api. Seed só num deploy:
#   sudo env SEED_SIMULADO=1 frota-deploy --force
# Sem RDS (DB_LOCAL=1, padrão) liga o Postgres em container (perfil db-local).
set -euo pipefail

DIR=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE=/opt/frota/.env
ENV_LOCAL=/opt/frota/.env.local
export IMAGE_TAG=${1:-local}

# SEED_SIMULADO do ambiente (sudo env SEED_SIMULADO=1 ...) vale mais que o dos arquivos
SEED_CLI=${SEED_SIMULADO:-}
env_files=(--env-file "$ENV_FILE")
# shellcheck disable=SC1090
set -a && . "$ENV_FILE"
if [ -s "$ENV_LOCAL" ]; then
  env_files+=(--env-file "$ENV_LOCAL")
  # shellcheck disable=SC1090
  . "$ENV_LOCAL"
fi
set +a
[ -z "$SEED_CLI" ] || export SEED_SIMULADO=$SEED_CLI

profiles=()
[ "${DB_LOCAL:-1}" = 1 ] && profiles+=(--profile db-local)

compose=(docker compose --project-name frota --project-directory "$DIR"
  -f "$DIR/docker-compose.prod.yml" "${env_files[@]}" "${profiles[@]}")

# um build por vez: o do Next usa quase toda a memória de uma t4g.medium (com swap)
for svc in api web agent; do
  echo "deploy: build $svc ($IMAGE_TAG)"
  "${compose[@]}" build "$svc"
done
"${compose[@]}" pull --quiet --ignore-buildable
"${compose[@]}" up -d --remove-orphans --wait --wait-timeout 600
"${compose[@]}" ps

docker image prune -af --filter "until=72h" >/dev/null || true
docker builder prune -f --filter "until=72h" >/dev/null || true
echo "deploy: ok, $IMAGE_TAG em https://app.$DOMAIN"
