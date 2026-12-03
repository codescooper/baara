"""Tests de la sauvegarde BARAFOR (rotation, clés S3, signature, bout en bout).

  python3 -m unittest deploy/kvm4/test_ops.py -v

Le bout en bout demande `age`, `age-keygen` et moto (serveur S3 de test) ;
il est sauté s'ils manquent. La signature est comparée à celle de botocore.
"""
import datetime
import importlib.util
import json
import os
import pathlib
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import barafor_s3  # noqa: E402

UTC = datetime.timezone.utc


def load_backup():
    spec = importlib.util.spec_from_file_location("barafor_backup", HERE / "backup.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


try:
    backup = load_backup()
except ImportError:  # fcntl absent hors Unix
    backup = None

CFG = {"S3_ENDPOINT": "https://s3.example.test", "S3_REGION": "eu-west-1", "S3_BUCKET": "barafor-test",
       "S3_ACCESS_KEY_ID": "AKIDEXAMPLE", "S3_SECRET_ACCESS_KEY": "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
       "S3_PREFIX": "barafor"}


@unittest.skipIf(backup is None, "backup.py ne se charge que sous Unix")
class RotationTest(unittest.TestCase):
    def names(self, start, days, deploys_per_day=0):
        paths = []
        for d in range(days):
            day = start + datetime.timedelta(days=d)
            paths.append(pathlib.Path("barafort-" + day.replace(hour=4, minute=20).strftime("%Y%m%dT%H%M%SZ") + ".tgz.age"))
            for n in range(deploys_per_day):
                paths.append(pathlib.Path("barafort-deploy-" + day.replace(hour=9, minute=n).strftime("%Y%m%dT%H%M%SZ") + ".tgz.age"))
        return paths

    def test_daily_weekly_monthly_and_deploy_are_separate(self):
        start = datetime.datetime(2026, 7, 1, tzinfo=UTC)
        paths = self.names(start, 150, deploys_per_day=3)
        keep = backup.archives_to_keep(paths)
        daily = sorted(p for p in keep if not p.name.startswith("barafort-deploy-"))
        deploy = sorted(p for p in keep if p.name.startswith("barafort-deploy-"))
        self.assertEqual(len(deploy), 5)
        # 7 derniers jours, plus des semaines et des mois plus anciens.
        last = start + datetime.timedelta(days=149)
        for d in range(7):
            stamp = (last - datetime.timedelta(days=d)).strftime("%Y%m%d")
            self.assertTrue(any(stamp in p.name for p in daily), stamp)
        dates = sorted(backup.parse_name(p)[1] for p in daily)
        self.assertLessEqual(len(daily), 7 + 4 + 3)
        self.assertEqual(len({(d.year, d.month) for d in dates}), 3, "trois mois couverts")
        self.assertEqual(dates[0].month, 9, "la plus ancienne date de deux mois avant le dernier")

    def test_many_deploys_never_evict_daily_history(self):
        start = datetime.datetime(2026, 11, 1, tzinfo=UTC)
        paths = self.names(start, 10, deploys_per_day=20)
        keep = backup.archives_to_keep(paths)
        self.assertEqual(sum(1 for p in keep if not p.name.startswith("barafort-deploy-")) >= 7, True)

    def test_unknown_names_are_kept(self):
        odd = pathlib.Path("barafort-manuel.tgz.age")
        self.assertIn(odd, backup.archives_to_keep([odd]))

    def test_offsite_folders(self):
        monday = datetime.datetime(2026, 12, 7, 4, 20, tzinfo=UTC)
        first = datetime.datetime(2027, 1, 1, 4, 20, tzinfo=UTC)
        self.assertEqual(backup.offsite_keys(CFG, "daily", "a", monday), ["barafor/daily/a", "barafor/weekly/a"])
        self.assertEqual(backup.offsite_keys(CFG, "daily", "a", first), ["barafor/daily/a", "barafor/monthly/a"])
        self.assertEqual(backup.offsite_keys(CFG, "deploy", "a", monday), ["barafor/deploy/a"])


class ConfigTest(unittest.TestCase):
    def test_disabled_when_empty_and_refuses_plain_http(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / "s3.env"
            self.assertIsNone(barafor_s3.load_config(path))
            path.write_text("S3_ENDPOINT=http://s3.example.test\nS3_REGION=x\nS3_BUCKET=b\nS3_ACCESS_KEY_ID=k\nS3_SECRET_ACCESS_KEY=s\n")
            with self.assertRaises(barafor_s3.S3Error):
                barafor_s3.load_config(path)
            path.write_text("S3_ENDPOINT=https://s3.example.test/\nS3_BUCKET=b\n")
            with self.assertRaises(barafor_s3.S3Error):
                barafor_s3.load_config(path)


class ContainerHealthTest(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location("barafor_health", HERE / "health.py")
        self.health = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.health)

    def state(self, status, streak, running=True):
        return {"Running": running, "Status": "running" if running else "exited",
                "Health": {"Status": status, "FailingStreak": streak}}

    def test_unhealthy_right_after_pause_is_not_an_outage(self):
        # Observé sur KVM4 le 3 décembre 2026 juste après docker pause/unpause.
        self.assertTrue(self.health.container_ok(self.state("unhealthy", 0))[0])

    def test_real_failures_still_alert(self):
        self.assertFalse(self.health.container_ok(self.state("unhealthy", 3))[0])
        self.assertFalse(self.health.container_ok(self.state("starting", 1))[0])
        self.assertFalse(self.health.container_ok(self.state("healthy", 0, running=False))[0])

    def test_healthy_and_no_healthcheck(self):
        self.assertTrue(self.health.container_ok(self.state("healthy", 0))[0])
        self.assertTrue(self.health.container_ok({"Running": True, "Status": "running"})[0])


class SignatureTest(unittest.TestCase):
    """La signature doit être identique à celle du SDK officiel (botocore)."""

    def capture(self, method, key="", query=None, body=b"", headers=None):
        captured = {}

        def fake_urlopen(request, timeout=None):
            captured["request"] = request
            raise barafor_s3.urllib.error.URLError("arrêt du test")

        original = barafor_s3.urllib.request.urlopen
        barafor_s3.urllib.request.urlopen = fake_urlopen
        try:
            with self.assertRaises(barafor_s3.S3Error):
                barafor_s3._request(CFG, method, key, query=query, body=body, headers=headers,
                                    now=datetime.datetime(2026, 12, 2, 4, 20, tzinfo=UTC))
        finally:
            barafor_s3.urllib.request.urlopen = original
        return captured["request"]

    def assert_same_as_botocore(self, ours, method, body, headers):
        try:
            from botocore.auth import S3SigV4Auth
            from botocore.awsrequest import AWSRequest
            from botocore.credentials import Credentials
        except ImportError:
            self.skipTest("botocore absent")
        aws = AWSRequest(method=method, url=ours.full_url, data=body, headers={
            "x-amz-date": "20261202T042000Z", "x-amz-content-sha256": ours.get_header("X-amz-content-sha256"), **headers})
        signer = S3SigV4Auth(Credentials(CFG["S3_ACCESS_KEY_ID"], CFG["S3_SECRET_ACCESS_KEY"]), "s3", CFG["S3_REGION"])
        signer._modify_request_before_signing = lambda request: None
        from unittest import mock
        with mock.patch("botocore.auth.get_current_datetime", return_value=datetime.datetime(2026, 12, 2, 4, 20)):
            signer.add_auth(aws)
        self.assertEqual(ours.get_header("Authorization"), aws.headers["Authorization"])

    def test_put_matches_botocore(self):
        headers = {"content-md5": "abc==", "x-amz-meta-sha256": "ff"}
        ours = self.capture("PUT", "barafor/daily/barafort-2026 x.tgz.age", body=b"archive", headers=headers)
        self.assertEqual(ours.full_url, "https://s3.example.test/barafor-test/barafor/daily/barafort-2026%20x.tgz.age")
        self.assert_same_as_botocore(ours, "PUT", b"archive", headers)

    def test_list_matches_botocore(self):
        ours = self.capture("GET", query={"list-type": "2", "prefix": "barafor/daily/"})
        self.assertEqual(ours.full_url, "https://s3.example.test/barafor-test?list-type=2&prefix=barafor%2Fdaily%2F")
        self.assert_same_as_botocore(ours, "GET", b"", {})


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@unittest.skipIf(backup is None or not shutil.which("age") or not shutil.which("age-keygen"), "age absent")
class EndToEndTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            from moto.server import ThreadedMotoServer
        except ImportError:
            raise unittest.SkipTest("moto absent")
        cls.port = free_port()
        cls.server = ThreadedMotoServer(ip_address="127.0.0.1", port=cls.port)
        cls.server.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        self.app, self.keys, bin_dir = self.tmp / "app", self.tmp / "keys", self.tmp / "bin"
        for d in (self.app / "data", self.keys, bin_dir):
            d.mkdir(parents=True)
        db = sqlite3.connect(self.app / "data" / "barafort.sqlite")
        db.executescript("CREATE TABLE local_users(id); INSERT INTO local_users VALUES (1),(2);"
                         "CREATE TABLE shop_sales(id); INSERT INTO shop_sales VALUES ('BA-1');")
        db.commit()
        db.close()
        (self.app / "compose.json").write_text("{}")
        (self.app / "production.env").write_text("SECRET=x\n")
        (bin_dir / "docker").write_text("#!/bin/sh\nexit 0\n")
        (bin_dir / "docker").chmod(0o755)
        subprocess.run(["age-keygen", "-o", str(self.keys / "backup.agekey")], check=True, capture_output=True)
        self.offline = self.tmp / "offline.agekey"
        subprocess.run(["age-keygen", "-o", str(self.offline)], check=True, capture_output=True)
        public = subprocess.check_output(["age-keygen", "-y", str(self.offline)]).decode().strip()
        (self.keys / "barafor-offline.recipients").write_text("# clé de la cheffe de projet\n" + public + "\n")
        self.bucket = "barafor-" + self.tmp.name.lower().replace("_", "")[:20]
        self.s3env = self.keys / "barafor-s3.env"
        self.write_s3(self.port)
        barafor_s3._request(barafor_s3.load_config(self.s3env), "PUT")  # création du bucket
        self.env = {**os.environ, "PATH": str(bin_dir) + os.pathsep + os.environ["PATH"],
                    "BARAFOR_APP_ROOT": str(self.app), "BARAFOR_KEYS_DIR": str(self.keys)}

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def write_s3(self, port):
        self.s3env.write_text(f"S3_ENDPOINT=http://127.0.0.1:{port}\nS3_REGION=us-east-1\nS3_BUCKET={self.bucket}\n"
                              "S3_ACCESS_KEY_ID=test\nS3_SECRET_ACCESS_KEY=test\nS3_PREFIX=barafor\n")

    def run_backup(self, kind):
        return subprocess.run([sys.executable, str(HERE / "backup.py")], env={**self.env, "BARAFOR_BACKUP_KIND": kind},
                              capture_output=True, text=True)

    def test_daily_backup_goes_offsite_and_restores_without_server_key(self):
        result = self.run_backup("daily")
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads((self.app / "last-daily-backup.json").read_text())
        self.assertEqual(report["offsite"], "ok")
        self.assertEqual(report["offline_recipients"], 1)
        self.assertTrue(report["offsite_objects"][0].startswith("barafor/daily/barafort-"))
        cfg = barafor_s3.load_config(self.s3env)
        self.assertEqual(len(barafor_s3.list_keys(cfg, "barafor/daily/")), 1)
        # Le serveur a disparu : seule la clé hors serveur reste.
        (self.keys / "backup.agekey").unlink()  # clé de repli utilisée faute de barafor-backup.agekey
        out = self.tmp / "restauration"
        restored = subprocess.run([sys.executable, str(HERE / "restore-from-s3.py"), "--config", str(self.s3env),
                                   "--identity", str(self.offline), "--out", str(out)], capture_output=True, text=True)
        self.assertEqual(restored.returncode, 0, restored.stderr)
        summary = json.loads(restored.stdout[restored.stdout.index("{"):])
        self.assertEqual(summary["integrity"], "ok")
        self.assertEqual(summary["counts"], {"local_users": 2, "shop_sales": 1})
        self.assertEqual((out / "production.env").read_text(), "SECRET=x\n")

    def test_deploy_backup_uses_its_own_name_and_folder(self):
        result = self.run_backup("deploy")
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads((self.app / "last-backup.json").read_text())
        self.assertTrue(report["archive"].startswith("barafort-deploy-"))
        self.assertEqual(report["offsite_objects"], ["barafor/deploy/" + report["archive"]])
        self.assertFalse((self.app / "last-daily-backup.json").exists())

    def test_offsite_without_offline_key_is_refused(self):
        (self.keys / "barafor-offline.recipients").unlink()
        result = self.run_backup("daily")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("sans clé hors serveur", result.stderr)

    def test_unreachable_storage_fails_daily_but_not_deploy(self):
        self.write_s3(free_port())
        daily = self.run_backup("daily")
        self.assertNotEqual(daily.returncode, 0)
        report = json.loads((self.app / "last-daily-backup.json").read_text())
        self.assertEqual(report["offsite"], "error")
        self.assertTrue((self.app / "backups" / report["archive"]).exists(), "l'archive locale reste")
        deploy = self.run_backup("deploy")
        self.assertEqual(deploy.returncode, 0, deploy.stderr)

    def test_mixed_key_types_are_refused(self):
        (self.keys / "barafor-offline.recipients").write_text("age1pq1" + "q" * 60 + "\n")
        result = self.run_backup("daily")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("types différents", result.stderr)

    def test_local_only_when_storage_not_configured(self):
        self.s3env.unlink()
        result = self.run_backup("daily")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads((self.app / "last-daily-backup.json").read_text())["offsite"], "disabled")


if __name__ == "__main__":
    unittest.main()
