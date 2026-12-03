#!/usr/bin/env bash
# Installe la sauvegarde et la surveillance BARAFOR (scripts, client S3, unités systemd).
# Ne touche ni à l'application ni au minuteur de déploiement.
set -Eeuo pipefail
APP_ROOT="${BARAFOR_APP_ROOT:-/opt/awema-barafort}"
SRC="${BARAFOR_REPOSITORY:-$APP_ROOT/repository}/deploy/kvm4"
[[ "$(id -u)" -eq 0 ]] || { echo "Exécutez ce script avec root." >&2; exit 1; }
KEYS="${BARAFOR_KEYS_DIR:-/opt/awema-ops/keys}"
# Clé serveur propre à BARAFOR, post-quantique (age >= 1.3), du même type que la clé hors serveur.
if [[ ! -f "$KEYS/barafor-backup.agekey" ]]; then
  ( umask 077; age-keygen -o "$KEYS/barafor-backup.agekey" 2>/dev/null )
fi
install -m 0700 "$SRC/backup.py" "$APP_ROOT/backup.py"
install -m 0600 "$SRC/barafor_s3.py" "$APP_ROOT/barafor_s3.py"
install -m 0644 "$SRC/awema-barafort-backup.service" /etc/systemd/system/awema-barafort-backup.service
install -m 0644 "$SRC/awema-barafort-backup-daily.service" /etc/systemd/system/awema-barafort-backup-daily.service
install -m 0644 "$SRC/awema-barafort-backup.timer" /etc/systemd/system/awema-barafort-backup.timer
install -m 0700 "$SRC/health.py" "$APP_ROOT/health.py"
install -m 0644 "$SRC/awema-barafort-health.service" /etc/systemd/system/awema-barafort-health.service
install -m 0644 "$SRC/awema-barafort-health.timer" /etc/systemd/system/awema-barafort-health.timer
if [[ -z "${BARAFOR_SKIP_RELOAD:-}" ]]; then
  systemctl daemon-reload
  systemctl enable awema-barafort-backup.timer
  systemctl enable --now awema-barafort-health.timer
fi
echo "Sauvegarde et surveillance installées. Test : systemctl start awema-barafort-backup-daily.service"
