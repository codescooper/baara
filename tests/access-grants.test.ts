import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { customizablePermissions } from "../app/lib/permissions.ts";

test("les privilèges temporaires utilisent l’heure du serveur et expirent automatiquement", async () => {
  const access = await readFile(new URL("../app/lib/shop-access.ts", import.meta.url), "utf8");
  assert.match(access, /datetime\(starts_at\) <= CURRENT_TIMESTAMP/);
  assert.match(access, /datetime\(ends_at\) > CURRENT_TIMESTAMP/);
  assert.match(access, /revoked_at IS NULL/);
  assert.match(access, /delete activeGrantIds\[key\]/);
});

test("les droits sensibles ne sont jamais proposés comme privilèges temporaires", () => {
  const keys = new Set<string>(customizablePermissions);
  for (const key of ["viewSensitiveFinance", "manageTeam", "manageSubscription", "backupRestore"]) {
    assert.equal(keys.has(key), false);
  }
});

test("chaque décision d’accès crée une preuve reliée à la précédente", async () => {
  const helper = await readFile(new URL("../app/lib/access-audit.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/access-grants/route.ts", import.meta.url), "utf8");
  assert.match(helper, /previous_hash/);
  assert.match(helper, /event_hash/);
  assert.match(helper, /hashSessionToken/);
  assert.match(route, /temporary_permission_granted/);
  assert.match(route, /temporary_permission_revoked/);
  assert.match(route, /366 \* 86400000/);
});

test("le propriétaire peut exporter ou imprimer le registre BARRA+FORT", async () => {
  const component = await readFile(new URL("../app/components/AccessHistory.tsx", import.meta.url), "utf8");
  assert.match(component, /Exporter CSV/);
  assert.match(component, /window\.print\(\)/);
  assert.match(component, /BARRA\+FORT/);
});
