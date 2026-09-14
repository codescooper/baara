import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("le journal réunit les actions métier et identifie leur auteur", () => {
  const events = read("app/api/events/route.ts");
  const sync = read("app/api/sync/route.ts");
  assert.match(events, /actor_email/);
  assert.match(events, /stock_adjusted/);
  assert.match(events, /catalog_updated/);
  assert.match(events, /qr_updated/);
  assert.match(sync, /auditProductChanges/);
  assert.match(sync, /actorUserId: user\.userId/);
});

test("les coûts et bénéfices sont calculés côté serveur et réservés au propriétaire", () => {
  const events = read("app/api/events/route.ts");
  const journal = read("app/components/Journal.tsx");
  assert.match(events, /access\.permissions\.viewSensitiveFinance/);
  assert.match(events, /purchaseCost/);
  assert.match(events, /grossProfit/);
  assert.doesNotMatch(events, /metadata: raw/);
  assert.match(journal, /showSensitiveFinance/);
  assert.match(journal, /Coût d’achat/);
  assert.match(journal, /Bénéfice brut/);
  assert.match(journal, /Avant dépenses de fonctionnement/);
});

