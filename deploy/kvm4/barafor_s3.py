"""Client S3 minimal (signature AWS v4), sans dépendance hors de la bibliothèque standard.

Sert à la copie hors serveur des sauvegardes BARAFOR (backup.py) et à la
restauration depuis n'importe quelle machine (restore-from-s3.py).
Compatible avec tout stockage objet S3 : AWS, Backblaze B2, Scaleway, OVH,
Cloudflare R2, Wasabi, MinIO… Adressage par chemin (endpoint/bucket/objet).

Configuration (fichier KEY=VALUE, ou variables d'environnement) :
  S3_ENDPOINT           https://s3.fr-par.scw.cloud
  S3_REGION             fr-par (« auto » pour R2)
  S3_BUCKET             barafor-sauvegardes
  S3_ACCESS_KEY_ID      …
  S3_SECRET_ACCESS_KEY  …
  S3_PREFIX             barafor (facultatif)
"""

import base64
import datetime
import hashlib
import hmac
import os
import pathlib
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

REQUIRED = ("S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY")


class S3Error(Exception):
    pass


def load_config(path=None):
    """Lit le fichier de configuration puis complète avec l'environnement.
    Renvoie None si rien n'est configuré (copie hors serveur désactivée)."""
    values = {}
    if path and pathlib.Path(path).is_file():
        for line in pathlib.Path(path).read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    for key in REQUIRED + ("S3_PREFIX",):
        if os.environ.get(key):
            values[key] = os.environ[key]
    if not any(values.get(k) for k in REQUIRED):
        return None
    missing = [k for k in REQUIRED if not values.get(k)]
    if missing:
        raise S3Error("configuration S3 incomplète : " + ", ".join(missing))
    if not values["S3_ENDPOINT"].startswith("https://") and not values["S3_ENDPOINT"].startswith("http://127.0.0.1"):
        raise S3Error("S3_ENDPOINT doit être en https://")
    values["S3_ENDPOINT"] = values["S3_ENDPOINT"].rstrip("/")
    values["S3_PREFIX"] = values.get("S3_PREFIX", "barafor").strip("/")
    return values


def _sign(key, msg):
    return hmac.new(key, msg.encode(), hashlib.sha256).digest()


def _request(cfg, method, key="", query=None, body=b"", headers=None, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    day = now.strftime("%Y%m%d")
    endpoint = urllib.parse.urlsplit(cfg["S3_ENDPOINT"])
    path = "/" + urllib.parse.quote(cfg["S3_BUCKET"], safe="")
    if key:
        path += "/" + urllib.parse.quote(key, safe="/-_.~")
    query = sorted((query or {}).items())
    canonical_query = "&".join(
        urllib.parse.quote(k, safe="-_.~") + "=" + urllib.parse.quote(str(v), safe="-_.~") for k, v in query
    )
    payload_hash = hashlib.sha256(body).hexdigest()
    all_headers = {"host": endpoint.netloc, "x-amz-content-sha256": payload_hash, "x-amz-date": amz_date}
    for name, value in (headers or {}).items():
        all_headers[name.lower()] = str(value).strip()
    signed = sorted(all_headers)
    canonical_request = "\n".join([
        method,
        path,
        canonical_query,
        "".join(name + ":" + all_headers[name] + "\n" for name in signed),
        ";".join(signed),
        payload_hash,
    ])
    scope = day + "/" + cfg["S3_REGION"] + "/s3/aws4_request"
    to_sign = "\n".join(["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(canonical_request.encode()).hexdigest()])
    signing_key = _sign(_sign(_sign(_sign(("AWS4" + cfg["S3_SECRET_ACCESS_KEY"]).encode(), day), cfg["S3_REGION"]), "s3"), "aws4_request")
    signature = hmac.new(signing_key, to_sign.encode(), hashlib.sha256).hexdigest()
    all_headers["authorization"] = (
        "AWS4-HMAC-SHA256 Credential=" + cfg["S3_ACCESS_KEY_ID"] + "/" + scope
        + ", SignedHeaders=" + ";".join(signed) + ", Signature=" + signature
    )
    url = cfg["S3_ENDPOINT"] + path + ("?" + canonical_query if canonical_query else "")
    del all_headers["host"]
    request = urllib.request.Request(url, data=body if method == "PUT" else None, method=method, headers=all_headers)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status, dict(response.headers), response.read()
    except urllib.error.HTTPError as error:
        detail = error.read()[:300].decode(errors="replace")
        raise S3Error(f"{method} {key or '/'} : HTTP {error.code} {detail}") from None
    except urllib.error.URLError as error:
        raise S3Error(f"{method} {key or '/'} : {error.reason}") from None


def object_key(cfg, *parts):
    return "/".join([cfg["S3_PREFIX"], *parts]) if cfg["S3_PREFIX"] else "/".join(parts)


def put_file(cfg, key, path, sha256_hex):
    """Envoie un fichier ; le stockage vérifie lui-même l'empreinte SHA-256 et MD5."""
    body = pathlib.Path(path).read_bytes()
    if hashlib.sha256(body).hexdigest() != sha256_hex:
        raise S3Error("empreinte locale changée avant l'envoi : " + str(path))
    md5 = base64.b64encode(hashlib.md5(body).digest()).decode()
    _request(cfg, "PUT", key, body=body, headers={
        "content-md5": md5,
        "content-type": "application/octet-stream",
        "x-amz-meta-sha256": sha256_hex,
    })


def head(cfg, key):
    _, headers, _ = _request(cfg, "HEAD", key)
    return {k.lower(): v for k, v in headers.items()}


def get(cfg, key):
    return _request(cfg, "GET", key)[2]


def list_keys(cfg, prefix):
    """Liste (clé, taille, date) sous un préfixe, toutes pages comprises."""
    ns = "{http://s3.amazonaws.com/doc/2006-03-01/}"
    keys, token = [], None
    while True:
        query = {"list-type": "2", "prefix": prefix}
        if token:
            query["continuation-token"] = token
        root = ET.fromstring(_request(cfg, "GET", query=query)[2])
        for item in root.findall(ns + "Contents"):
            keys.append((item.findtext(ns + "Key"), int(item.findtext(ns + "Size") or 0), item.findtext(ns + "LastModified")))
        if root.findtext(ns + "IsTruncated") != "true":
            return keys
        token = root.findtext(ns + "NextContinuationToken")
