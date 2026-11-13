import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("un nouveau sous-compte reçoit un lien d’activation sans mot de passe partagé", async () => {
  const route = await readFile(new URL("../app/api/team/route.ts", import.meta.url), "utf8");
  assert.match(route, /createResetCode\(\)/);
  assert.match(route, /hashResetCode\(activationCode\)/);
  assert.match(route, /\+48 hours/);
  assert.match(route, /activation: \{ code: activationCode/);
  assert.doesNotMatch(route, /body\.password/);
});

test("le propriétaire peut recréer un accès pour un membre actif", async () => {
  const route = await readFile(new URL("../app/api/team/access-link/route.ts", import.meta.url), "utf8");
  assert.match(route, /access\.permissions\.manageTeam/);
  assert.match(route, /m\.shop_owner_id = \?/);
  assert.match(route, /member\.status !== "active"/);
  assert.match(route, /member_access_link_created/);
  assert.match(route, /UPDATE password_reset_codes SET used_at/);
});

test("le lien préremplit l’e-mail et le code de première connexion", async () => {
  const page = await readFile(new URL("../app/connexion/page.tsx", import.meta.url), "utf8");
  const form = await readFile(new URL("../app/connexion/LocalSignIn.tsx", import.meta.url), "utf8");
  const team = await readFile(new URL("../app/components/TeamManagement.tsx", import.meta.url), "utf8");
  assert.match(page, /normalizeResetCode\(params\.code/);
  assert.match(form, /type="hidden" value=\{initialResetCode\}/);
  assert.match(form, /Compte à activer/);
  assert.match(form, /history\.replaceState/);
  assert.match(team, /Aider à se connecter/);
  assert.match(team, /Ouvrir WhatsApp/);
  assert.match(team, /Aucun e-mail automatique n’est envoyé/);
});

test("un changement de mot de passe invalide tous les anciens liens", async () => {
  const route = await readFile(new URL("../app/api/auth/reset-password/route.ts", import.meta.url), "utf8");
  assert.match(route, /WHERE email = \? AND used_at IS NULL/);
  assert.match(route, /DELETE FROM local_sessions WHERE user_id/);
  assert.match(route, /clearAuthFailures\(request, email\)/);
});

test("une session expirée conserve le sous-compte saisi et revient à l’équipe", async () => {
  const team = await readFile(new URL("../app/components/TeamManagement.tsx", import.meta.url), "utf8");
  const page = await readFile(new URL("../app/boutique/page.tsx", import.meta.url), "utf8");
  const auth = await readFile(new URL("../app/connexion/LocalSignIn.tsx", import.meta.url), "utf8");
  assert.match(team, /credentials: "same-origin"/);
  assert.match(team, /response\.status === 401/);
  assert.match(team, /TEAM_DRAFT_KEY/);
  assert.match(team, /\/boutique\?view=equipe/);
  assert.match(page, /allowedViews/);
  assert.match(auth, /Votre session a expiré/);
});
