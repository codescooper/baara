import pathlib,subprocess,datetime,os,shutil,sqlite3,tarfile,hashlib,json,tempfile,fcntl,signal
os.umask(0o077)
b=pathlib.Path('/opt/awema-barafort');out=b/'backups';out.mkdir(exist_ok=True,mode=0o700)
lock=open(b/'backup.lock','a')
fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
def interrupted(signum,frame): raise SystemExit('Backup interrupted')
signal.signal(signal.SIGTERM,interrupted)
stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
def run(args,**kw):return subprocess.run(args,check=True,**kw)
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
 for f in ['compose.json','production.env','owner-bootstrap.txt']:shutil.copy2(b/f,p/f)
 recipient=subprocess.check_output(['age-keygen','-y','/opt/awema-ops/keys/backup.agekey']).decode().strip()
 encrypted=out/('barafort-'+stamp+'.tgz.age')
 process=subprocess.Popen(['age','-r',recipient,'-o',str(encrypted)],stdin=subprocess.PIPE)
 try:
  with tarfile.open(fileobj=process.stdin,mode='w|gz') as t:
   for f in p.iterdir():t.add(f,arcname=f.name)
 finally:process.stdin.close()
 assert process.wait()==0
 digest=hashlib.sha256(encrypted.read_bytes()).hexdigest()
 checksum=pathlib.Path(str(encrypted)+'.sha256');checksum.write_text(digest+'  '+encrypted.name+'\n')
 # Verify the encrypted backup restores independently before reporting success.
 restore=p/'verified';restore.mkdir()
 dec=subprocess.Popen(['age','-d','-i','/opt/awema-ops/keys/backup.agekey',str(encrypted)],stdout=subprocess.PIPE)
 with tarfile.open(fileobj=dec.stdout,mode='r|gz') as t:t.extractall(restore,filter='data')
 assert dec.wait()==0
 restored=sqlite3.connect(restore/'data/barafort.sqlite')
 assert restored.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
 assert restored.execute('SELECT count(*) FROM local_users').fetchone()[0]==users
 restored.close()
 # Off-site copy is optional: BARAFOR_BACKUP_OFFSITE=user@host (port 22222), empty = local archives only.
 # KVM1 is unavailable since 2026-11-28, so the systemd unit leaves it empty until it returns.
 offsite=os.environ.get('BARAFOR_BACKUP_OFFSITE','').strip()
 if offsite:
  ssh='ssh -p 22222 -o BatchMode=yes -o ConnectTimeout=20 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/opt/awema-ops/keys/known_hosts -i /opt/awema-ops/keys/offsite'
  run(['rsync','-a','--checksum','-e',ssh,str(encrypted),str(checksum),offsite+':./'],timeout=120)
 report={'timestamp':stamp,'status':'PASS','restore_integrity':'ok','users':users,'archive':encrypted.name,'sha256':digest,'offsite':offsite or 'none (local only)','note':'writers paused only during snapshot copy; encrypted restore verified; seven newest local archives retained'}
 (b/'last-backup.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
 for old in sorted(out.glob('barafort-*.tgz.age'))[:-7]:
  assert old.resolve().parent==out.resolve()
  old.unlink();pathlib.Path(str(old)+'.sha256').unlink(missing_ok=True)
