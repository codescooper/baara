#!/usr/bin/env bash
set -Eeuo pipefail

APP_ROOT="${BARAFOR_APP_ROOT:-/opt/awema-barafort}"
REPOSITORY="${BARAFOR_REPOSITORY:-$APP_ROOT/repository}"
COMPOSE_FILE="$APP_ROOT/compose.yaml"
DEPLOY_ENV="$APP_ROOT/deploy.env"
PRODUCTION_ENV="$APP_ROOT/production.env"
STATE_FILE="$APP_ROOT/deployed.sha"
FAILED_FILE="$APP_ROOT/failed.sha"
# Commit dont la sauvegarde préalable a échoué, avec l'heure (epoch) de l'échec.
BACKUP_BLOCKED_FILE="$APP_ROOT/backup-blocked"
BACKUP_RETRY_SECONDS="${BARAFOR_BACKUP_RETRY_SECONDS:-3600}"
LOCK_FILE="/run/lock/awema-barafort-deploy.lock"
REMOTE="${BARAFOR_GIT_REMOTE:-origin}"
BRANCH="${BARAFOR_GIT_BRANCH:-main}"
PUBLIC_ORIGIN="${BARAFOR_PUBLIC_ORIGIN:-https://barafort.awema.cloud}"
GOOGLE_ENABLED="${NEXT_PUBLIC_GOOGLE_AUTH_ENABLED:-false}"
# Suivi SigNoz, facultatif : absent ou défectueux, il ne doit jamais bloquer un déploiement.
OBSERVABILITY_FILE="${BARAFOR_OBSERVABILITY_FILE-/opt/observability/instrumentation/overrides/barafort.yaml}"
OBSERVABILITY_PRELOAD="${BARAFOR_OBSERVABILITY_PRELOAD:-/opt/observability/instrumentation/node/preload.cjs}"

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
fail() { log "ERREUR: $*" >&2; exit 1; }

[[ "$(id -u)" -eq 0 ]] || fail "ce déploiement doit être exécuté par root"
[[ -d "$REPOSITORY/.git" ]] || fail "dépôt absent: $REPOSITORY"
[[ -f "$PRODUCTION_ENV" ]] || fail "configuration privée absente: $PRODUCTION_ENV"
[[ -f "$COMPOSE_FILE" ]] || fail "compose absent: $COMPOSE_FILE"
mkdir -p "$(dirname "$LOCK_FILE")"
exec 9>"$LOCK_FILE"
flock -n 9 || { log "un déploiement est déjà en cours"; exit 0; }

cd "$REPOSITORY"
git diff --quiet && git diff --cached --quiet || fail "le dépôt de production contient des modifications locales"
git fetch --quiet --prune "$REMOTE" "$BRANCH"
target="$(git rev-parse "$REMOTE/$BRANCH")"
current="$(cat "$STATE_FILE" 2>/dev/null || true)"
failed="$(cat "$FAILED_FILE" 2>/dev/null || true)"

[[ "$target" != "$current" ]] || { log "déjà à jour: ${target:0:12}"; exit 0; }
[[ "$target" != "$failed" ]] || { log "commit déjà refusé: ${target:0:12}"; exit 0; }
# Après un échec de sauvegarde, ne pas reconstruire ni retester toutes les
# 5 minutes : attendre BACKUP_RETRY_SECONDS avant une nouvelle tentative.
if read -r blocked_sha blocked_at < "$BACKUP_BLOCKED_FILE" 2>/dev/null && [[ "$blocked_sha" == "$target" ]]; then
  wait_left=$(( blocked_at + BACKUP_RETRY_SECONDS - $(date +%s) ))
  (( wait_left <= 0 )) || { log "sauvegarde préalable en échec pour ${target:0:12}; nouvelle tentative dans ${wait_left}s"; exit 0; }
fi
if [[ -n "$current" ]] && ! git merge-base --is-ancestor "$current" "$target"; then
  fail "mise à jour non linéaire refusée; intervention requise"
fi

git checkout --quiet --detach "$target"
image="awema-barafort:${target}"
candidate="awema-barafort-candidate-${target:0:12}"
cleanup() { docker rm -f "$candidate" >/dev/null 2>&1 || true; }
trap cleanup EXIT

if docker image inspect "$image" >/dev/null 2>&1; then
  log "image ${image} déjà construite; réutilisation"
else
log "construction de ${image}"
docker build \
  --build-arg "NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN=$PUBLIC_ORIGIN" \
  --build-arg "NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=$GOOGLE_ENABLED"   --build-arg "NEXT_PUBLIC_BAARA_BUILD=${target:0:12}" \
  --label "org.opencontainers.image.revision=$target" \
  --label "org.opencontainers.image.source=https://github.com/codescooper/baara" \
  -t "$image" .
fi

log "test du candidat isolé"
docker run -d --name "$candidate" --network none \
  --env-file "$PRODUCTION_ENV" \
  -e BAARA_PUBLIC_ORIGIN="$PUBLIC_ORIGIN" \
  --tmpfs /data:rw,noexec,nosuid,size=128m,uid=1000,gid=1000 \
  "$image" >/dev/null
for _ in $(seq 1 60); do
  status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$candidate" 2>/dev/null || true)"
  [[ "$status" == healthy ]] && break
  [[ "$status" == exited || "$status" == dead || "$status" == unhealthy ]] && {
    docker logs --tail 100 "$candidate" >&2 || true
    printf '%s\n' "$target" > "$FAILED_FILE"
    fail "le candidat n'est pas sain"
  }
  sleep 2
done
[[ "${status:-}" == healthy ]] || { printf '%s\n' "$target" > "$FAILED_FILE"; fail "délai de santé du candidat dépassé"; }
cleanup
trap - EXIT

# Use the same service UID and real volume before touching the running service.
# An image storage failure must not restart or take the shop offline.
log "contrôle du stockage photo sur le volume réel"
if ! docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --mount "type=bind,src=$APP_ROOT/data,dst=/data" \
  --entrypoint node "$image" scripts/check-image-storage.ts; then
  printf '%s\n' "$target" > "$FAILED_FILE"
  fail "contrôle du stockage photo refusé; application en place conservée"
fi

previous_image="$(docker inspect --format '{{.Config.Image}}' awema-barafort 2>/dev/null || true)"
log "sauvegarde préalable"
if ! systemctl start awema-barafort-backup.service || systemctl is-failed --quiet awema-barafort-backup.service; then
  printf '%s %s\n' "$target" "$(date +%s)" > "$BACKUP_BLOCKED_FILE"
  fail "la sauvegarde préalable a échoué; nouvelle tentative dans ${BACKUP_RETRY_SECONDS}s"
fi
rm -f "$BACKUP_BLOCKED_FILE"

# Keep the installed configuration unchanged if the candidate or its volume
# was refused; install the candidate definition only after the checks.
install -m 0644 deploy/kvm4/compose.yaml "$COMPOSE_FILE"

umask 077
{
  printf 'BARAFOR_IMAGE=%s\n' "$image"
  printf 'BARAFOR_PUBLIC_ORIGIN=%s\n' "$PUBLIC_ORIGIN"
} > "$DEPLOY_ENV.new"
mv "$DEPLOY_ENV.new" "$DEPLOY_ENV"

rollback() {
  [[ -n "$previous_image" ]] || return 0
  log "retour automatique vers $previous_image"
  {
    printf 'BARAFOR_IMAGE=%s\n' "$previous_image"
    printf 'BARAFOR_PUBLIC_ORIGIN=%s\n' "$PUBLIC_ORIGIN"
  } > "$DEPLOY_ENV.new"
  mv "$DEPLOY_ENV.new" "$DEPLOY_ENV"
  docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" up -d --no-deps web || true
}

wait_healthy() {
  for _ in $(seq 1 "${1:-60}"); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' awema-barafort 2>/dev/null || true)"
    [[ "$status" == healthy ]] && return 0
    [[ "$status" == exited || "$status" == dead || "$status" == unhealthy ]] && return 1
    sleep 2
  done
  return 1
}

https_ok() {
  for _ in $(seq 1 "${1:-30}"); do
    curl --fail --silent --max-time 10 "$health_url" >/dev/null && return 0
    sleep 2
  done
  return 1
}

health_url="${PUBLIC_ORIGIN%/}/api/health"
observed=false
if [[ -n "$OBSERVABILITY_FILE" && -r "$OBSERVABILITY_FILE" && -r "$OBSERVABILITY_PRELOAD" ]] &&
  docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" -f "$OBSERVABILITY_FILE" config --quiet >/dev/null 2>&1; then
  log "bascule de l'application avec le suivi SigNoz"
  if docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" -f "$OBSERVABILITY_FILE" up -d --no-deps web &&
    wait_healthy 45 && https_ok 10; then
    observed=true
  else
    # Le suivi est peut-être en cause : juger la version sans lui avant de la refuser.
    log "échec avec le suivi SigNoz; nouvel essai sans lui"
    docker logs --tail 40 awema-barafort >&2 || true
  fi
else
  log "suivi SigNoz indisponible; déploiement sans lui"
fi

if [[ "$observed" != true ]]; then
log "bascule de l'application"
if docker compose --env-file "$DEPLOY_ENV" -f "$COMPOSE_FILE" up -d --no-deps web; then
  wait_healthy || true
else
  # Ne pas quitter ici (set -e) : la version précédente doit être rétablie.
  status="échec de docker compose"
fi
fi
if [[ "${status:-}" != healthy ]]; then
  docker logs --tail 100 awema-barafort >&2 || true
  printf '%s\n' "$target" > "$FAILED_FILE"
  rollback
  fail "la nouvelle version n'est pas saine"
fi

if [[ "$observed" != true ]] && ! https_ok; then
  printf '%s\n' "$target" > "$FAILED_FILE"
  rollback
  fail "le contrôle HTTPS a échoué: $health_url"
fi

printf '%s\n' "$target" > "$STATE_FILE"
rm -f "$FAILED_FILE"
# Garder seulement l'image en service et la précédente (retour arrière).
docker images awema-barafort --format '{{.Repository}}:{{.Tag}}' | while read -r old; do
  [[ "$old" == "$image" || "$old" == "$previous_image" ]] || docker rmi "$old" >/dev/null 2>&1 || true
done
log "déploiement réussi: ${target:0:12} (suivi SigNoz: $observed)"
