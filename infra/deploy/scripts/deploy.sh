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
# Disco: avisa no log acima de DISCO_LIMITE % (80). Depois de um deploy ok, apaga todo o cache
# do build (docker builder prune -af); antes do build, também, se o disco já passou do limite.
# O .env.local perde os \r (arquivo salvo no Windows) antes de ser lido.
set -euo pipefail

DIR=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE=/opt/frota/.env
ENV_LOCAL=/opt/frota/.env.local
export IMAGE_TAG=${1:-local}
# acima disso o log avisa; antes do build, também limpa o cache (o build sozinho ocupa ~6 GB)
DISCO_LIMITE=${DISCO_LIMITE:-80}

# uso (%) do disco onde o Docker guarda imagens e cache do build
uso_disco() {
  local raiz
  raiz=$(docker info -f '{{.DockerRootDir}}' 2>/dev/null || true)
  [ -d "$raiz" ] || raiz=/
  df -P "$raiz" | awk 'NR == 2 { sub("%", "", $5); print $5 }'
}

# avisa no log e devolve 1 quando o disco passou do limite
conferir_disco() {
  local uso
  uso=$(uso_disco)
  if [ "${uso:-0}" -gt "$DISCO_LIMITE" ]; then
    echo "deploy: AVISO disco em $uso % (limite $DISCO_LIMITE %) $1" >&2
    return 1
  fi
  echo "deploy: disco em $uso % $1"
}

# .env.local editado no Windows: o \r no fim do valor quebra a assinatura da AWS (S3,
# Rekognition) e os tokens. Tira antes de ler (o compose lê o mesmo arquivo).
if [ -s "$ENV_LOCAL" ] && grep -q $'\r' "$ENV_LOCAL"; then
  sed -i 's/\r//g' "$ENV_LOCAL"
  echo "deploy: removido o CR (fim de linha do Windows) de $ENV_LOCAL"
fi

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

# cache de um build que falhou por falta de espaço (ENOSPC) faria o próximo falhar também
conferir_disco "antes do build" || docker builder prune -af >/dev/null || true

# um build por vez: o do Next usa quase toda a memória de uma t4g.medium (com swap)
for svc in api web agent; do
  echo "deploy: build $svc ($IMAGE_TAG)"
  "${compose[@]}" build "$svc"
done
"${compose[@]}" pull --quiet --ignore-buildable
"${compose[@]}" up -d --remove-orphans --wait --wait-timeout 600
"${compose[@]}" ps

# deploy ok: o cache do build (~6 GB por build) encheu o disco de 30 GB em 29/11
docker image prune -af --filter "until=72h" >/dev/null || true
docker builder prune -af >/dev/null || true
conferir_disco "depois da limpeza" || true
echo "deploy: ok, $IMAGE_TAG em https://app.$DOMAIN"
