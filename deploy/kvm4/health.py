#!/usr/bin/python3
"""Surveillance BARAFOR sur KVM4 (toutes les 5 minutes).

Contrôles : page de santé publique, conteneur, fraîcheur de la sauvegarde
quotidienne et de sa copie hors serveur, espace disque.
Écrit /opt/awema-barafort/health.json (lisible par le moniteur Awema) et envoie
une alerte à chaque changement d'état (passage au rouge, retour au vert), puis
un rappel toutes les 6 heures tant que c'est rouge.

Canal d'alerte (facultatif) dans /opt/awema-ops/keys/barafor-alert.env :
  ALERT_TELEGRAM_BOT_TOKEN=…   ALERT_TELEGRAM_CHAT_ID=…
  ALERT_NTFY_URL=https://ntfy.sh/<sujet-secret>
"""
import datetime, json, os, pathlib, shutil, subprocess, urllib.parse, urllib.request

APP = pathlib.Path(os.environ.get('BARAFOR_APP_ROOT', '/opt/awema-barafort'))
ALERT_CONFIG = pathlib.Path(os.environ.get('BARAFOR_ALERT_CONFIG', '/opt/awema-ops/keys/barafor-alert.env'))
URL = os.environ.get('BARAFOR_HEALTH_URL', 'https://barafort.awema.cloud/api/health')
STATE = APP / 'health.json'
REMIND_SECONDS = 6 * 3600


def check_http():
    try:
        with urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'barafor-health'}), timeout=20) as r:
            return r.status == 200, 'HTTP ' + str(r.status)
    except Exception as e:
        return False, type(e).__name__ + ': ' + str(e)[:120]


def container_ok(state):
    """Juge l'état Docker du conteneur (champ State de docker inspect).

    Après une pause (la sauvegarde gèle le conteneur quelques secondes), Docker
    peut afficher « unhealthy » environ une minute alors que ses derniers
    contrôles réussissent (FailingStreak à 0). Une vraie panne a au moins un échec
    en cours : seul ce cas compte.
    """
    health = state.get('Health') or {}
    status = health.get('Status', state.get('Status', '?'))
    if not state.get('Running'):
        return False, state.get('Status', '?')
    if status == 'unhealthy' and health.get('FailingStreak', 1) == 0:
        return True, 'unhealthy sans échec récent (reprise après pause)'
    return status in ('healthy', 'running'), status


def check_container():
    try:
        return container_ok(json.loads(subprocess.check_output(['docker', 'inspect', 'awema-barafort']))[0]['State'])
    except Exception as e:
        return False, type(e).__name__


def check_backup(now):
    try:
        r = json.loads((APP / 'last-daily-backup.json').read_text())
        when = datetime.datetime.strptime(r['timestamp'], '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc)
        hours = (now - when).total_seconds() / 3600
        ok = r.get('status') == 'PASS' and hours < 30
        return ok, f"{r['timestamp']} ({hours:.0f} h)"
    except Exception as e:
        return False, 'aucune sauvegarde quotidienne lisible (' + type(e).__name__ + ')'


def check_offsite():
    try:
        r = json.loads((APP / 'last-daily-backup.json').read_text())
        return r.get('offsite') == 'ok', r.get('offsite', '?') + (' : ' + r['offsite_error'] if r.get('offsite_error') else '')
    except Exception as e:
        return False, type(e).__name__


def check_disk():
    d = shutil.disk_usage('/')
    return d.free / d.total > 0.15, str(round(d.free / 1024 ** 3)) + ' Go libres'


def load_alert_config():
    values = {}
    if ALERT_CONFIG.is_file():
        for line in ALERT_CONFIG.read_text().splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                k, v = line.split('=', 1)
                values[k.strip()] = v.strip().strip('"\'')
    return values


def send_alert(text):
    cfg, sent = load_alert_config(), []
    if cfg.get('ALERT_TELEGRAM_BOT_TOKEN') and cfg.get('ALERT_TELEGRAM_CHAT_ID'):
        data = urllib.parse.urlencode({'chat_id': cfg['ALERT_TELEGRAM_CHAT_ID'], 'text': text}).encode()
        urllib.request.urlopen('https://api.telegram.org/bot' + cfg['ALERT_TELEGRAM_BOT_TOKEN'] + '/sendMessage', data=data, timeout=20)
        sent.append('telegram')
    if cfg.get('ALERT_NTFY_URL'):
        urllib.request.urlopen(urllib.request.Request(cfg['ALERT_NTFY_URL'], data=text.encode(), headers={'Title': 'BARAFOR'}), timeout=20)
        sent.append('ntfy')
    return sent


def main():
    now = datetime.datetime.now(datetime.timezone.utc)
    checks = []
    for name, fn in [('Page de santé', check_http), ('Conteneur', check_container),
                     ('Sauvegarde quotidienne', lambda: check_backup(now)),
                     ('Copie hors serveur', check_offsite), ('Disque', check_disk)]:
        ok, detail = fn()
        checks.append({'name': name, 'ok': bool(ok), 'detail': detail})
    ok = all(c['ok'] for c in checks)
    try:
        previous = json.loads(STATE.read_text())
    except Exception:
        previous = {'ok': True, 'alerted': None}
    alerted = previous.get('alerted')
    failing = [c for c in checks if not c['ok']]
    message = None
    if not ok and (previous.get('ok', True) or not alerted
                   or (now - datetime.datetime.fromisoformat(alerted)).total_seconds() > REMIND_SECONDS):
        message = 'BARAFOR en panne :\n' + '\n'.join('- ' + c['name'] + ' : ' + c['detail'] for c in failing)
    elif ok and not previous.get('ok', True):
        message = 'BARAFOR rétabli : tous les contrôles sont au vert.'
    channels = []
    if message:
        try:
            channels = send_alert(message)
        except Exception as e:
            channels = ['échec : ' + type(e).__name__]
        alerted = now.isoformat() if not ok else None
    result = {'updated': now.isoformat(), 'ok': ok, 'checks': checks, 'alerted': alerted,
              'last_alert_channels': channels or previous.get('last_alert_channels', [])}
    tmp = STATE.with_suffix('.tmp')
    tmp.write_text(json.dumps(result, indent=2, ensure_ascii=False))
    tmp.chmod(0o644)
    tmp.replace(STATE)
    print(json.dumps(result, ensure_ascii=False))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
