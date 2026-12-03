import pathlib,subprocess,datetime,os,shutil,sqlite3,tarfile,hashlib,json,tempfile,fcntl,signal,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
import barafor_s3

os.umask(0o077)
b=pathlib.Path(os.environ.get('BARAFOR_APP_ROOT','/opt/awema-barafort'));out=b/'backups'
KEYS=pathlib.Path(os.environ.get('BARAFOR_KEYS_DIR','/opt/awema-ops/keys'))
# Clé propre à BARAFOR (post-quantique, créée par install-ops.sh) ; à défaut, la clé Awema partagée.
SERVER_KEY=KEYS/'barafor-backup.agekey' if (KEYS/'barafor-backup.agekey').is_file() else KEYS/'backup.agekey'
# Clés publiques age gardées hors de KVM4 (une par ligne). Sans elles, une copie
# hors serveur ne servirait à rien si le serveur disparaît avec sa clé.
OFFLINE_RECIPIENTS=KEYS/'barafor-offline.recipients'
S3_CONFIG=KEYS/'barafor-s3.env'
# daily : lancée par le minuteur, compte dans la rotation 7/4/3.
# deploy : lancée avant chaque déploiement, rotation séparée (5 dernières).
KIND=os.environ.get('BARAFOR_BACKUP_KIND','deploy').strip() or 'deploy'
KEEP_DAILY,KEEP_WEEKLY,KEEP_MONTHLY,KEEP_DEPLOY=7,4,3,5

def parse_name(path):
 """barafort-<stamp>.tgz.age (quotidienne) ou barafort-deploy-<stamp>.tgz.age."""
 name=path.name.removesuffix('.tgz.age')
 kind,stamp=('deploy',name.removeprefix('barafort-deploy-')) if name.startswith('barafort-deploy-') else ('daily',name.removeprefix('barafort-'))
 try:return kind,datetime.datetime.strptime(stamp,'%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc)
 except ValueError:return None,None

def archives_to_keep(paths):
 """Quotidiennes : la plus récente de chacun des 7 derniers jours, des 4 dernières
 semaines ISO et des 3 derniers mois. Déploiement : les 5 plus récentes."""
 dated=[(p,)+parse_name(p) for p in paths]
 dated=sorted([d for d in dated if d[1]],key=lambda d:d[2],reverse=True)
 keep=set()
 for kind,limit,bucket in [('daily',KEEP_DAILY,lambda t:t.date()),('daily',KEEP_WEEKLY,lambda t:t.isocalendar()[:2]),('daily',KEEP_MONTHLY,lambda t:(t.year,t.month))]:
  seen=[]
  for p,k,t in dated:
   if k!=kind or bucket(t) in seen:continue
   if len(seen)==limit:break
   seen.append(bucket(t));keep.add(p)
 keep.update([p for p,k,t in dated if k=='deploy'][:KEEP_DEPLOY])
 # Une archive au nom inconnu n'est jamais effacée.
 keep.update(p for p in paths if parse_name(p)[0] is None)
 return keep

def offsite_keys(cfg,kind,name,when):
 """daily/ toujours ; weekly/ le lundi ; monthly/ le 1er ; deploy/ pour les déploiements.
 La durée de conservation de chaque dossier se règle côté stockage (cycle de vie)."""
 if kind=='deploy':return [barafor_s3.object_key(cfg,'deploy',name)]
 keys=[barafor_s3.object_key(cfg,'daily',name)]
 if when.isoweekday()==1:keys.append(barafor_s3.object_key(cfg,'weekly',name))
 if when.day==1:keys.append(barafor_s3.object_key(cfg,'monthly',name))
 return keys

def recipients():
 server=subprocess.check_output(['age-keygen','-y',str(SERVER_KEY)]).decode().strip()
 offline=[]
 if OFFLINE_RECIPIENTS.is_file():
  offline=[l.strip() for l in OFFLINE_RECIPIENTS.read_text().splitlines() if l.strip() and not l.startswith('#')]
  assert all(r.startswith('age1') for r in offline),'clé publique hors serveur invalide'
 # age refuse de mélanger clés post-quantiques (age1pq1…) et classiques dans un même fichier.
 if len({r.startswith('age1pq1') for r in [server]+offline})>1:
  raise SystemExit('Clés de types différents (post-quantique et classique) : '+str(SERVER_KEY)+' et '+str(OFFLINE_RECIPIENTS)+' doivent être du même type.')
 return server,offline

def run(args,**kw):return subprocess.run(args,check=True,**kw)

def main():
 assert KIND in ('daily','deploy'),'BARAFOR_BACKUP_KIND doit valoir daily ou deploy'
 out.mkdir(exist_ok=True,mode=0o700)
 lock=open(b/'backup.lock','a')
 fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 def interrupted(signum,frame): raise SystemExit('Backup interrupted')
 signal.signal(signal.SIGTERM,interrupted)
 now=datetime.datetime.now(datetime.timezone.utc)
 stamp=now.strftime('%Y%m%dT%H%M%SZ')
 s3=barafor_s3.load_config(S3_CONFIG)
 server,offline=recipients()
 if s3 and not offline:
  raise SystemExit('Copie S3 configurée sans clé hors serveur ('+str(OFFLINE_RECIPIENTS)+') : refusée, elle serait illisible si KVM4 disparaît.')
 with tempfile.TemporaryDirectory(prefix='snapshot-',dir=out) as tmp:
  p=pathlib.Path(tmp)
  # Pausing all writers preserves the main SQLite file + WAL and its media as one snapshot.
  run(['docker','pause','awema-barafort'],stdout=subprocess.DEVNULL)
  try:shutil.copytree(b/'data',p/'data')
  finally:run(['docker','unpause','awema-barafort'],stdout=subprocess.DEVNULL)
  db=sqlite3.connect(p/'data/barafort.sqlite')
  assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
  users=db.execute('SELECT count(*) FROM local_users').fetchone()[0]
  db.close()
  for f in ['compose.json','production.env','owner-bootstrap.txt']:
   if (b/f).exists():shutil.copy2(b/f,p/f)
  name=('barafort-deploy-' if KIND=='deploy' else 'barafort-')+stamp+'.tgz.age'
  encrypted=out/name
  args=['age','-r',server]
  for r in offline:args+=['-r',r]
  process=subprocess.Popen(args+['-o',str(encrypted)],stdin=subprocess.PIPE)
  try:
   with tarfile.open(fileobj=process.stdin,mode='w|gz') as t:
    for f in p.iterdir():t.add(f,arcname=f.name)
  finally:process.stdin.close()
  assert process.wait()==0
  digest=hashlib.sha256(encrypted.read_bytes()).hexdigest()
  checksum=pathlib.Path(str(encrypted)+'.sha256');checksum.write_text(digest+'  '+encrypted.name+'\n')
  # Verify the encrypted backup restores independently before reporting success.
  restore=p/'verified';restore.mkdir()
  dec=subprocess.Popen(['age','-d','-i',str(SERVER_KEY),str(encrypted)],stdout=subprocess.PIPE)
  with tarfile.open(fileobj=dec.stdout,mode='r|gz') as t:t.extractall(restore,filter='data')
  assert dec.wait()==0
  restored=sqlite3.connect(restore/'data/barafort.sqlite')
  assert restored.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
  assert restored.execute('SELECT count(*) FROM local_users').fetchone()[0]==users
  restored.close()
 offsite,offsite_error=[], None
 if s3:
  try:
   for key in offsite_keys(s3,KIND,name,now):
    # Le stockage refuse l'envoi si l'empreinte SHA-256 signée ou le MD5 ne correspondent pas.
    barafor_s3.put_file(s3,key,encrypted,digest)
    try:meta=barafor_s3.head(s3,key)
    except barafor_s3.S3Error as e:
     # Une clé « écriture seule » (recommandée : elle ne peut ni lire ni effacer) refuse la relecture.
     if 'HTTP 403' not in str(e):raise
     meta=None
    if meta is not None:
     assert int(meta.get('content-length','-1'))==encrypted.stat().st_size,'taille distante différente : '+key
    offsite.append(key)
  except Exception as e:offsite_error=str(e)[:300]
 report={'timestamp':stamp,'kind':KIND,'status':'PASS','restore_integrity':'ok','users':users,'archive':name,'sha256':digest,
  'offline_recipients':len(offline),
  'offsite':'disabled' if not s3 else ('error' if offsite_error else 'ok'),'offsite_objects':offsite,
  'note':'writers paused only during snapshot copy; encrypted restore verified; rotation 7 daily / 4 weekly / 3 monthly + 5 deploy'}
 if offsite_error:report['offsite_error']=offsite_error
 data=json.dumps(report,indent=2)
 (b/'last-backup.json').write_text(data)
 if KIND=='daily':(b/'last-daily-backup.json').write_text(data)
 print(json.dumps(report))
 paths=sorted(out.glob('barafort-*.tgz.age'))
 keep=archives_to_keep(paths)
 for old in paths:
  if old in keep:continue
  assert old.resolve().parent==out.resolve()
  old.unlink();pathlib.Path(str(old)+'.sha256').unlink(missing_ok=True)
 # Une copie hors serveur manquée fait échouer la sauvegarde quotidienne (alerte),
 # mais ne bloque pas un déploiement : l'archive locale vérifiée existe.
 if offsite_error and KIND=='daily':raise SystemExit('Copie hors serveur échouée : '+offsite_error)

if __name__=='__main__':main()
