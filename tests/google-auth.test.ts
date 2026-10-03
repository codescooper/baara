import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { safeReturnPath } from "../app/lib/oauth-utils.ts";

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Google OAuth ne permet que les retours internes", () => {
  assert.equal(safeReturnPath("/boutique?view=equipe"), "/boutique?view=equipe");
  assert.equal(safeReturnPath("https://evil.example/vol"), "/boutique");
  assert.equal(safeReturnPath("//evil.example/vol"), "/boutique");
  assert.equal(safeReturnPath(undefined), "/boutique");
});

test("le parcours Google protège le code avec state, nonce et PKCE", async () => {
  const auth = await read("app/lib/google-auth.ts");
  const start = await read("app/api/auth/google/start/route.ts");
  const callback = await read("app/api/auth/google/callback/route.ts");
  assert.match(auth, /code_challenge_method.*S256/);
  assert.match(auth, /jwtVerify/);
  assert.match(auth, /email_verified !== true/);
  assert.match(start, /oauth_login_states/);
  assert.match(callback, /DELETE FROM oauth_login_states/);
  assert.match(callback, /provider_subject/);
});

test("une inscription Google bêta reste liée à l’invitation", async () => {
  const callback = await read("app/api/auth/google/callback/route.ts");
  const form = await read("app/connexion/LocalSignIn.tsx");
  assert.match(callback, /betaInvitesRequired/);
  assert.match(callback, /code_hash = \? AND email = \?/);
  assert.match(form, /Saisissez votre code d’invitation/);
  assert.match(form, /Continuer avec Google/);
});
