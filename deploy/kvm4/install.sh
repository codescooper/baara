#!/usr/bin/env bash
set -Eeuo pipefail

APP_ROOT="${BARAFOR_APP_ROOT:-/opt/awema-barafort}"
REPOSITORY="$APP_ROOT/repository"
REPOSITORY_URL="${BARAFOR_REPOSITORY_URL:-https://github.com/codescooper/baara.git}"

[[ "$(id -u)" -eq 0 ]] || { echo "Exécutez ce script avec root." >&2; exit 1; }
[[ -f "$APP_ROOT/production.env" ]] || { echo "Configuration privée absente: $APP_ROOT/production.env" >&2; exit 1; }
mkdir -p "$APP_ROOT"
# Provision an empty data root only on a new installation. Do not rewrite
# ownership of a restored volume or follow a symlink.
if [[ ! -e "$APP_ROOT/data" && ! -L "$APP_ROOT/data" ]]; then
  mkdir -m 0700 -- "$APP_ROOT/data"
  chown --no-dereference 1000:1000 -- "$APP_ROOT/data"
fi
if [[ ! -d "$REPOSITORY/.git" ]]; then
  git clone --branch main --single-branch "$REPOSITORY_URL" "$REPOSITORY"
fi
git -C "$REPOSITORY" fetch --quiet --prune origin main
git -C "$REPOSITORY" checkout --quiet --detach origin/main
install -m 0644 "$REPOSITORY/deploy/kvm4/compose.yaml" "$APP_ROOT/compose.yaml"
install -m 0755 "$REPOSITORY/deploy/kvm4/update.sh" /usr/local/sbin/awema-barafort-update
install -m 0700 "$REPOSITORY/deploy/kvm4/backup.py" "$APP_ROOT/backup.py"
install -m 0644 "$REPOSITORY/deploy/kvm4/awema-barafort-backup.service" /etc/systemd/system/awema-barafort-backup.service
install -m 0644 "$REPOSITORY/deploy/kvm4/awema-barafort-backup.timer" /etc/systemd/system/awema-barafort-backup.timer
install -m 0644 "$REPOSITORY/deploy/kvm4/awema-barafort-deploy.service" /etc/systemd/system/awema-barafort-deploy.service
install -m 0644 "$REPOSITORY/deploy/kvm4/awema-barafort-deploy.timer" /etc/systemd/system/awema-barafort-deploy.timer
systemctl daemon-reload
systemctl enable --now awema-barafort-backup.timer awema-barafort-deploy.timer
echo "Installation terminée. Lancez: systemctl start awema-barafort-deploy.service"
