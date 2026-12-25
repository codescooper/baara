// Bilan sur une période : calcul partagé (Accueil, Bilan, assistant) et route du propriétaire.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-bilan-"));
process.env.BAARA_DATA_DIR = dataDir;
const { env } = await import("../server/runtime.ts");
const { buildReport, changePercent, evolution, previousPeriod } = await import("../app/lib/period-report.ts");
const { menuSections, sectionOf } = await import("../app/lib/navigation.ts");
const { permissionsByRole } = await import("../app/lib/permissions.ts");
const route = await import("../app/api/bilan/route.ts");
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });
const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;

const sale = (id: string, createdAt: string, price: number, extra: object = {}) =>
  ({ id, createdAt, total: price, method: "Espèces", items: [{ name: "Coque", productId: 1, qty: 1, price, cost: 400 }], ...extra });
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

test("la période comparée est la même partie du mois précédent, ou autant de jours avant", () => {
  assert.deepEqual(previousPeriod("2026-12-01", "2026-12-20"), { first: "2026-11-01", last: "2026-11-20" });
  assert.deepEqual(previousPeriod("2026-11-01", "2026-11-30"), { first: "2026-10-01", last: "2026-10-31" });
  assert.deepEqual(previousPeriod("2026-03-01", "2026-03-30"), { first: "2026-02-01", last: "2026-02-28" });
  assert.deepEqual(previousPeriod("2026-01-01", "2026-01-10"), { first: "2025-12-01", last: "2025-12-10" });
  assert.deepEqual(previousPeriod("2026-12-14", "2026-12-20"), { first: "2026-12-07", last: "2026-12-13" });
  assert.equal(changePercent(1500, 1000), 50);
  assert.equal(changePercent(1500, 0), null);
});

test("le rapport écarte les ventes annulées et ne compte pas deux fois les achats", () => {
  const report = buildReport({
    sales: [sale("a", "2026-12-01T10:00:00.000Z", 1000), sale("b", "2026-12-03T10:00:00.000Z", 2000), sale("c", "2026-12-03T11:00:00.000Z", 9000, { cancelled: true }), sale("d", "2026-11-30T10:00:00.000Z", 5000)] as never,
    expenses: [{ id: 1, label: "Réassort", category: "Achats", amount: 700, createdAt: "2026-12-02T10:00:00.000Z" }, { id: 2, label: "Taxi", category: "Transport", amount: 300, createdAt: "2026-12-03T10:00:00.000Z" }],
    first: "2026-12-01", last: "2026-12-04", dayOf,
  });
  assert.equal(report.count, 2); assert.equal(report.total, 3000); assert.equal(report.cancelled, 1);
  assert.equal(report.gross, 2200); assert.equal(report.expensesTotal, 1000); assert.equal(report.result, 1900);
  // Empty days keep their place, so that the evolution reads true.
  assert.deepEqual(evolution(report).map((bucket) => bucket.total), [1000, 0, 2000, 0]);
  const year = buildReport({ sales: [sale("a", "2026-12-01T10:00:00.000Z", 1000)] as never, expenses: [], first: "2026-01-01", last: "2026-12-31", dayOf });
  assert.equal(evolution(year).length, 12);
});

test("le menu tient en sept rubriques et le bilan n’apparaît que chez le propriétaire", () => {
  const owner = menuSections(permissionsByRole.owner, { workshop: true, owner: true });
  assert.deepEqual(owner.map((section) => section.label), ["Accueil", "Caisse", "Atelier", "Stock", "Argent", "Équipe", "Plus"]);
  assert.equal(sectionOf(owner, "bilan")?.label, "Accueil");
  const seller = menuSections(permissionsByRole.seller, { workshop: false, owner: false });
  const views = seller.flatMap((section) => section.tabs.map((tab) => tab.view));
  for (const view of ["bilan", "reglages", "equipe", "atelier"]) assert.ok(!views.includes(view as never), view);
  assert.ok(views.includes("caisse")); assert.ok(views.includes("aide"));
});

async function person(name: string) {
  const id = crypto.randomUUID(), token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, 'x', 'x', CURRENT_TIMESTAMP)").bind(id, name, `${name}@bilan.test`).run();
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  return { id, token };
}
const ask = async (token: string | null, query: string) => {
  if (token) jar["baara-session"] = token; else delete jar["baara-session"];
  const response = await route.GET(new Request(`http://localhost/api/bilan?${query}`));
  return { status: response.status, data: await response.json() };
};

test("la route lit tout l’historique, compare, et compte les dépenses passées validées", async () => {
  const owner = await person("proprietaire"), seller = await person("vendeur"), stranger = await person("autre");
  const snapshot = async (id: string) => env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, 'x@bilan.test', ?, ?)")
    .bind(id, JSON.stringify({ shop: { name: "Boutique", country: "Côte d’Ivoire", currency: "FCFA", language: "fr", activity: "Commerce" }, products: [], sales: [], credits: [], expenses: [{ id: 1, label: "Taxi", category: "Transport", amount: 100, createdAt: "2026-03-05T10:00:00.000Z" }] }), new Date().toISOString()).run();
  await snapshot(owner.id); await snapshot(stranger.id);
  // These sales are only in the full history, not in the shop copy any more.
  const archive = (entry: ReturnType<typeof sale>) => env.DB.prepare("INSERT INTO shop_sales(owner_id, sale_id, created_at, cancelled, payload) VALUES(?, ?, ?, 0, ?)").bind(owner.id, entry.id, entry.createdAt, JSON.stringify(entry)).run();
  await archive(sale("fev", "2026-02-10T10:00:00.000Z", 1000)); await archive(sale("fev-fin", "2026-02-25T10:00:00.000Z", 8000)); await archive(sale("mars", "2026-03-10T10:00:00.000Z", 1500));
  const past = (status: string, amount: number) => env.DB.prepare("INSERT INTO backdated_expenses(id, owner_id, submitted_by, occurred_on, label, category, amount, currency, reason, status) VALUES(?, ?, ?, '2026-03-02', 'Loyer', 'Loyer', ?, 'FCFA', 'retard', ?)").bind(crypto.randomUUID(), owner.id, owner.id, amount, status).run();
  await past("approved", 200); await past("pending", 5000);

  const { status, data } = await ask(owner.token, "debut=2026-03-01&fin=2026-03-20");
  assert.equal(status, 200);
  assert.equal(data.report.total, 1500); assert.equal(data.report.expensesTotal, 300); assert.equal(data.report.result, 800);
  assert.deepEqual([data.previous.first, data.previous.last, data.previous.total], ["2026-02-01", "2026-02-20", 1000]);

  const other = await ask(stranger.token, "debut=2026-03-01&fin=2026-03-20");
  assert.equal(other.data.report.total, 0);
  assert.equal((await ask(owner.token, "debut=2026-03-20&fin=2026-03-01")).status, 400);
  assert.equal((await ask(owner.token, "debut=2026-02-30&fin=2026-03-01")).status, 400);
  assert.equal((await ask(owner.token, "debut=2024-01-01&fin=2026-03-01")).status, 400);
  assert.equal((await ask(null, "debut=2026-03-01&fin=2026-03-20")).status, 401);

  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'manager', 'active', '{}', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(crypto.randomUUID(), owner.id, seller.id, owner.id).run();
  assert.equal((await ask(seller.token, "debut=2026-03-01&fin=2026-03-20")).status, 403);
});
