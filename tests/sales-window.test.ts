import test from "node:test";
import assert from "node:assert/strict";
import { recentSales, SALES_WINDOW_DAYS, SALES_WINDOW_MAX } from "../app/lib/sales-window.ts";

const NOW = Date.parse("2026-12-02T12:00:00.000Z");
const DAY = 86_400_000;
const sale = (id: string, daysAgo: number) => ({ id, createdAt: new Date(NOW - daysAgo * DAY).toISOString() });

test("ventes récentes : les ventes de plus d'un mois quittent la copie de la boutique", () => {
  const sales = [sale("aujourdhui", 0), sale("semaine", 7), sale("ancienne", SALES_WINDOW_DAYS + 1)];
  assert.deepEqual(recentSales(sales, NOW).map((row) => row.id), ["aujourdhui", "semaine"]);
});

test("ventes récentes : rien à retirer renvoie la même liste (pas de nouvel envoi inutile)", () => {
  const sales = [sale("a", 0), sale("b", 3)];
  assert.equal(recentSales(sales, NOW), sales);
});

test("ventes récentes : une vente sans date reste visible", () => {
  assert.deepEqual(recentSales([{ id: "sans-date" }, sale("vieille", 90)], NOW).map((row) => row.id), ["sans-date"]);
});

test("ventes récentes : plafond en nombre, mais les deux derniers jours restent entiers", () => {
  const busy = Array.from({ length: SALES_WINDOW_MAX + 200 }, (_, index) => sale(`r${index}`, index < 1100 ? 1 : 20));
  const kept = recentSales(busy, NOW);
  assert.equal(kept.length, 1100, "les 1 100 ventes d'hier sont gardées, les plus anciennes au-delà du plafond partent");
  assert.ok(kept.every((row) => row.id.startsWith("r") && Number(row.id.slice(1)) < 1100));
  const older = Array.from({ length: SALES_WINDOW_MAX + 50 }, (_, index) => sale(`o${index}`, 5 + index / 100));
  const capped = recentSales(older, NOW);
  assert.equal(capped.length, SALES_WINDOW_MAX);
  assert.equal(capped[0].id, "o0", "l'ordre d'origine est conservé et les plus récentes restent");
});
