import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeResetCode } from "../app/lib/password-resets.ts";
test("les codes de récupération sont lisibles mais stockés sous forme de hash", async () => {
  const helper = await readFile(new URL("../app/lib/password-resets.ts", import.meta.url), "utf8");
  const adminRoute = await readFile(new URL("../app/api/password-resets/route.ts", import.meta.url), "utf8");
  assert.match(helper, /RESET-\$\{raw\.slice/);
  assert.match(helper, /hashSessionToken\(normalizeResetCode\(value\)\)/);
  assert.match(adminRoute, /code_hash, email, created_by/);
});

test("la réinitialisation invalide les sessions et consomme le code", async () => {
  const route = await readFile(new URL("../app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
  assert.match(route, /DELETE FROM local_sessions WHERE user_id/);
  assert.match(route, /used_at = CURRENT_TIMESTAMP/);
  assert.match(route, /Trop de tentatives/);
  assert.match(route, /Set-Cookie/);
});

test("un code reste utilisable quand une messagerie ajoute une URL Markdown", () => {
  assert.equal(normalizeResetCode("RESET-F4F9-37A0-80FE-2817](https://barafor.test/connexion?code=RESET-F4F9-37A0-80FE-2817)"), "RESET-F4F9-37A0-80FE-2817");
});
