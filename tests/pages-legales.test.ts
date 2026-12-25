// AUDIT P0-8 : mentions légales, confidentialité et conditions, accessibles sans compte.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { LEGAL, legalComplete } from "../app/lib/legal-info.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("P0-8 — les trois pages légales existent et sont liées depuis l'accueil et l'inscription", () => {
  for (const page of ["app/mentions-legales/page.tsx", "app/confidentialite/page.tsx", "app/conditions/page.tsx"]) assert.ok(existsSync(page), page);
  const links = read("app/components/LegalPage.tsx");
  for (const href of ["/mentions-legales", "/confidentialite", "/conditions"]) assert.ok(links.includes(`href="${href}"`), href);
  assert.match(read("app/page.tsx"), /<LegalLinks \/>/);
  assert.match(read("app/connexion/LocalSignIn.tsx"), /href="\/conditions"[\s\S]*href="\/confidentialite"/);
  const privacy = read("app/confidentialite/page.tsx");
  for (const topic of ["2013-450", "ARTCI", "GeniusPay", "cookies", "Vos droits"]) assert.ok(privacy.includes(topic), topic);
  // Les pages ne demandent pas de session : aucune ne lit le compte.
  for (const page of ["app/mentions-legales/page.tsx", "app/confidentialite/page.tsx", "app/conditions/page.tsx"]) assert.doesNotMatch(read(page), /requireChatGPTUser|getChatGPTUser/);
});

test("P0-8 — tant que l'identité de l'éditeur est incomplète, rien de légal n'est publié", () => {
  // No public page may show « à compléter »: the pages answer 404 and the links stay hidden.
  assert.match(read("app/components/LegalPage.tsx"), /if \(!legalComplete\(\)\) notFound\(\);/);
  assert.match(read("app/components/LegalPage.tsx"), /if \(!legalComplete\(\)\) return null;/);
  assert.match(read("app/connexion/LocalSignIn.tsx"), /mode === "register" && legalComplete\(\) &&/);
});

const missing = Object.entries(LEGAL).filter(([, value]) => !value || String(value).includes("à préciser")).map(([key]) => key);
test(`P0-8 — identité de l'éditeur complète${missing.length ? ` (manque : ${missing.join(", ")})` : ""}`, { todo: !legalComplete() }, () => {
  assert.deepEqual(missing, []);
});
