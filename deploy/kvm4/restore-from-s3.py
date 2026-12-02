#!/usr/bin/env python3
"""Restaure une sauvegarde BARAFOR depuis le stockage S3, sur n'importe quelle machine.

Sert au test de restauration mensuel et au plan de reprise si KVM4 est perdu.
Ne touche jamais à la production : l'archive est vérifiée puis extraite dans --out.

Prérequis : Python 3.11+, l'outil `age` (https://age-encryption.org), la clé privée
hors serveur, et un fichier de configuration S3 (voir barafor_s3.py) avec une clé
d'accès en lecture.

  python deploy/kvm4/restore-from-s3.py --config s3-lecture.env --identity barafor-offline.agekey --out ./restauration
"""

import argparse
import hashlib
import io
import json
import pathlib
import sqlite3
import subprocess
import sys
import tarfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import barafor_s3  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--config", required=True, help="fichier KEY=VALUE avec S3_ENDPOINT, S3_BUCKET…")
    parser.add_argument("--identity", required=True, help="clé privée age gardée hors serveur")
    parser.add_argument("--out", required=True, help="dossier vide où extraire la sauvegarde")
    parser.add_argument("--folder", default="daily", choices=["daily", "weekly", "monthly", "deploy"])
    parser.add_argument("--archive", help="nom exact de l'archive (par défaut : la plus récente)")
    parser.add_argument("--list", action="store_true", help="lister les archives disponibles et s'arrêter")
    args = parser.parse_args()

    cfg = barafor_s3.load_config(args.config)
    if not cfg:
        raise SystemExit("Configuration S3 vide : " + args.config)
    prefix = barafor_s3.object_key(cfg, args.folder) + "/"
    objects = sorted(k for k in barafor_s3.list_keys(cfg, prefix) if k[0].endswith(".tgz.age"))
    if not objects:
        raise SystemExit("Aucune archive sous " + prefix)
    if args.list:
        for key, size, modified in objects:
            print(f"{modified}  {size:>10}  {key.rsplit('/', 1)[-1]}")
        return
    key = prefix + args.archive if args.archive else objects[-1][0]

    out = pathlib.Path(args.out)
    if out.exists() and any(out.iterdir()):
        raise SystemExit("Le dossier de sortie doit être vide : " + str(out))
    out.mkdir(parents=True, exist_ok=True)

    print("Téléchargement de", key)
    expected = barafor_s3.head(cfg, key).get("x-amz-meta-sha256", "")
    body = barafor_s3.get(cfg, key)
    digest = hashlib.sha256(body).hexdigest()
    if expected and digest != expected:
        raise SystemExit(f"Empreinte différente : attendue {expected}, reçue {digest}")

    decrypted = subprocess.run(["age", "-d", "-i", args.identity], input=body, capture_output=True)
    if decrypted.returncode != 0:
        raise SystemExit("Déchiffrement refusé : " + decrypted.stderr.decode(errors="replace").strip())
    with tarfile.open(fileobj=io.BytesIO(decrypted.stdout), mode="r:gz") as archive:
        archive.extractall(out, filter="data")

    db = sqlite3.connect(out / "data" / "barafort.sqlite")
    integrity = db.execute("PRAGMA integrity_check").fetchone()[0]
    counts = {table: db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
              for table in ("local_users", "user_snapshots", "shop_sales")
              if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()}
    db.close()
    report = {"archive": key, "sha256": digest, "integrity": integrity, "counts": counts, "out": str(out.resolve())}
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if integrity != "ok":
        raise SystemExit("Base restaurée corrompue")


if __name__ == "__main__":
    main()
