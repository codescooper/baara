// AUDIT P1-12 : la journée d'une boutique suit le fuseau de son pays.
import test from "node:test";
import assert from "node:assert/strict";
import { dayBounds, dayIn, shopTimeZone } from "../app/lib/shop-time.ts";
import { expenseDay } from "../app/lib/backdated-expense.ts";

test("P1-12 — 00 h 30 à Cotonou, c'est déjà le lendemain ; à Abidjan, encore la veille", () => {
  const instant = new Date("2026-12-10T23:30:00Z");
  assert.equal(shopTimeZone({ country: "Bénin" }), "Africa/Porto-Novo");
  assert.equal(shopTimeZone({ country: "Côte d’Ivoire" }), "Africa/Abidjan");
  assert.equal(shopTimeZone({ country: "Pays inconnu" }), "Africa/Abidjan");
  assert.equal(dayIn(instant, shopTimeZone({ country: "Bénin" })), "2026-12-11");
  assert.equal(dayIn(instant, shopTimeZone({ country: "Côte d’Ivoire" })), "2026-12-10");
  assert.deepEqual(dayBounds("2026-12-11", "Africa/Douala"), { start: "2026-12-10T23:00:00.000Z", end: "2026-12-11T23:00:00.000Z" });
  assert.deepEqual(dayBounds("2026-12-11", "Africa/Abidjan"), { start: "2026-12-11T00:00:00.000Z", end: "2026-12-12T00:00:00.000Z" });
  // Une dépense passée « d'hier » : au Cameroun à 00 h 30, hier est le 10 ; le 11 est aujourd'hui.
  assert.equal(expenseDay("2026-12-10", instant, "Africa/Douala"), "2026-12-10");
  assert.equal(expenseDay("2026-12-11", instant, "Africa/Douala"), null);
});
