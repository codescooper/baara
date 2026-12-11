// Soldes justes (AUDIT P1-1, P1-2, P1-3, P1-5) : réponse perdue, versements identiques
// sur deux appareils, crédit d'une vente annulée, identifiants de vente uniques.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";
import { mergeSnapshots } from "../app/lib/merge.ts";
import { addPayment, closeSaleCredits } from "../app/lib/credit-ledger.ts";
import { generateReceiptId } from "../app/lib/utils.ts";
import type { AppState } from "../app/lib/sync.ts";
import type { Credit } from "../app/types.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-soldes-"));
process.env.BAARA_DATA_DIR = dataDir;
const { env } = await import("../server/runtime.ts");
const syncRoute = await import("../app/api/sync/route.ts");
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const shop = { name: "Boutique", currency: "XOF" } as unknown as AppState["shop"];
const riz = { id: 1, name: "Riz", emoji: "", price: 500, cost: 400, stock: 10, min: 2, unit: "kg" };
const state = (over: Partial<AppState> = {}): AppState => ({ shop, products: [riz], sales: [], expenses: [], credits: [], ...over } as AppState);
const credit = (over: Partial<Credit> = {}): Credit => ({ id: 7, customer: "Client test", phone: "", amount: 20000, paid: 0, due: "", reason: "Vente BA-1", saleId: "BA-1", ...over });

test("P1-1 — réassort envoyé, réponse perdue, puis vente : 59 et non 109", () => {
  const acknowledged = state();
  const sent = state({ products: [{ ...riz, stock: 60 }] });          // +50 reçu par le serveur
  const local = state({ products: [{ ...riz, stock: 59 }] });         // puis une vente
  const cloud = sent;                                                  // ce que le serveur a gardé
  assert.equal(mergeSnapshots(acknowledged, local, cloud).state.products[0].stock, 109, "l'ancienne base compte le réassort deux fois");
  assert.equal(mergeSnapshots(sent, local, cloud).state.products[0].stock, 59, "repartir de l'envoi appliqué");
});

test("P1-2 — deux versements identiques sur deux appareils comptent tous les deux", () => {
  const base = state({ credits: [credit()] });
  const local = state({ credits: [addPayment(credit(), 5000, "p-local", "2026-12-07T10:00:00.000Z")] });
  const cloud = state({ credits: [addPayment(credit(), 5000, "p-cloud", "2026-12-07T10:01:00.000Z")] });
  const { state: merged, conflicts } = mergeSnapshots(base, local, cloud);
  assert.deepEqual(conflicts, []);
  assert.equal(merged.credits[0].paid, 10000);
  assert.deepEqual(merged.credits[0].payments!.map((p) => p.id), ["p-local", "p-cloud"]);
  // Le même versement vu des deux côtés (réponse perdue) ne compte qu'une fois.
  const same = addPayment(credit(), 5000, "p-1", "2026-12-07T10:00:00.000Z");
  assert.equal(mergeSnapshots(base, state({ credits: [same] }), state({ credits: [same] })).state.credits[0].paid, 5000);
});

test("P1-2 — un ancien crédit sans liste se convertit de la même façon des deux côtés", () => {
  const legacy = credit({ paid: 3000 });
  const base = state({ credits: [legacy] });
  const local = state({ credits: [addPayment(legacy, 2000, "p-new", "2026-12-07T11:00:00.000Z")] });
  const cloud = state({ credits: [legacy] });
  const merged = mergeSnapshots(base, local, cloud).state.credits[0];
  assert.equal(merged.paid, 5000);
  assert.deepEqual(merged.payments!.map((p) => p.id), ["initial-7", "p-new"]);
});

test("P1-3 — annuler une vente à crédit ferme le crédit et signale ce qui a déjà été versé", () => {
  const { credits, refunds } = closeSaleCredits([credit({ paid: 5000 }), credit({ id: 8, saleId: "BA-2", reason: "Vente BA-2" })], "BA-1");
  assert.equal(credits[0].cancelled, true);
  assert.equal(credits[0].amount - credits[0].paid, 0, "plus rien à payer");
  assert.deepEqual(refunds, [{ customer: "Client test", paid: 5000 }]);
  assert.equal(credits[1].cancelled, undefined, "les autres crédits ne bougent pas");
  // Un ancien crédit, sans saleId, est retrouvé par son motif.
  const legacy = closeSaleCredits([credit({ saleId: undefined })], "BA-1").credits[0];
  assert.equal(legacy.cancelled, true);
});

test("P1-5 — deux ventes à la même milliseconde ont deux identifiants", () => {
  const ids = new Set(Array.from({ length: 200 }, () => generateReceiptId()));
  assert.equal(ids.size, 200);
});

async function session(name: string, email: string) {
  const id = crypto.randomUUID(), salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, name, email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  return { id, token };
}
const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;
const put = (body: unknown, headers: Record<string, string>) => syncRoute.PUT(new Request("http://localhost/api/sync", { method: "PUT", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
const copyOf = async (ownerId: string) => JSON.parse((await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(ownerId).first<{ payload: string }>())!.payload);

test("P1-1 — le serveur dit quels envois ont été appliqués, au refus comme à la lecture", async () => {
  const owner = await session("Propriétaire", "soldes@fixture.test");
  jar["baara-session"] = owner.token;
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(owner.id, "soldes@fixture.test", JSON.stringify(state()), "2026-12-07T08:00:00.000Z").run();
  const pushA = crypto.randomUUID();
  const applied = await put(state({ products: [{ ...riz, stock: 60 }] }), { "x-barafor-shop": owner.id, "x-barafor-version": "2026-12-07T08:00:00.000Z", "x-barafor-push": pushA });
  assert.equal(applied.status, 200);
  // La réponse s'est perdue : l'appareil renvoie avec l'ancienne version et cite son envoi.
  const refused = await put(state({ products: [{ ...riz, stock: 59 }] }), { "x-barafor-shop": owner.id, "x-barafor-version": "2026-12-07T08:00:00.000Z", "x-barafor-push": crypto.randomUUID(), "x-barafor-pending": `${pushA},${crypto.randomUUID()}` });
  assert.equal(refused.status, 409);
  assert.deepEqual((await refused.json() as { appliedPushes: string[] }).appliedPushes, [pushA]);
  const read = await syncRoute.GET(new Request("http://localhost/api/sync", { headers: { "x-barafor-pending": pushA } }));
  assert.deepEqual((await read.json() as { appliedPushes: string[] }).appliedPushes, [pushA]);
  assert.equal((await copyOf(owner.id)).products[0].stock, 60);
});

test("P1-3 — un caissier sans le droit crédits annule une vente à crédit : le serveur ferme le crédit", async () => {
  const owner = await session("Propriétaire 2", "soldes2@fixture.test");
  const cashier = await session("Caissier", "caissier-soldes@fixture.test");
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'cashier', 'active', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
    .bind(crypto.randomUUID(), owner.id, cashier.id, JSON.stringify({ cancelSales: true }), owner.id).run();
  const sale = { id: "BA-1", qrToken: crypto.randomUUID(), total: 20000, method: "Crédit", date: "", createdAt: new Date().toISOString(), items: [{ name: "Riz", qty: 1, price: 20000 }] };
  const version = "2026-12-07T09:00:00.000Z";
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(owner.id, "soldes2@fixture.test", JSON.stringify(state({ sales: [sale], credits: [credit()] } as unknown as Partial<AppState>)), version).run();
  jar["baara-session"] = cashier.token;
  // Le caissier ne voit pas les crédits : sa copie n'en contient pas.
  const cancelled = await put(state({ sales: [{ ...sale, cancelled: true }] } as unknown as Partial<AppState>), { "x-barafor-shop": owner.id, "x-barafor-version": version });
  assert.equal(cancelled.status, 200, await cancelled.clone().text());
  const stored = await copyOf(owner.id);
  assert.equal(stored.credits[0].cancelled, true);
  assert.equal(stored.credits[0].amount, 0);
});

test("P1-12 — la vente d'un vendeur est recalculée par le serveur, le prix négocié reste visible", async () => {
  const owner = await session("Propriétaire 3", "soldes3@fixture.test");
  const cashier = await session("Vendeur", "vendeur-soldes@fixture.test");
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'cashier', 'active', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
    .bind(crypto.randomUUID(), owner.id, cashier.id, JSON.stringify({}), owner.id).run();
  const version = "2026-12-07T10:00:00.000Z";
  const huile = { id: 2, name: "Huile 1 L", emoji: "", price: 1500, cost: 1100, stock: 30, min: 2, unit: "litre" };
  const savon = { id: 3, name: "Savon", emoji: "", price: 2000, cost: 1200, stock: 40, min: 2, unit: "pièce" };
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(owner.id, "soldes3@fixture.test", JSON.stringify(state({ products: [riz, huile, savon] } as unknown as Partial<AppState>)), version).run();
  jar["baara-session"] = cashier.token;
  const sale = {
    id: "BA-VENDEUR", qrToken: crypto.randomUUID(), method: "Espèces", date: "",
    total: 1, // total faux envoyé par le téléphone
    createdAt: "2031-01-01T00:00:00.000Z", // date dans le futur
    items: [
      { productId: savon.id, name: "Autre nom", qty: 2.7, price: 1500 }, // remise, quantité non entière pour une pièce
      { productId: 2, name: "Huile 1 L", qty: 0.5, price: 1500 }, // demi-litre
      { productId: riz.id, name: "Riz", qty: -4, price: 100 }, // ligne impossible
    ],
  };
  const sent = await put(state({ products: [riz, huile, savon], sales: [sale] } as unknown as Partial<AppState>), { "x-barafor-shop": owner.id, "x-barafor-version": version });
  assert.equal(sent.status, 200, await sent.clone().text());
  const stored = (await copyOf(owner.id)).sales.find((row: { id: string }) => row.id === "BA-VENDEUR") as unknown as { total: number; createdAt: string; items: Array<{ name: string; qty: number; price: number; listPrice?: number; cost?: number }> };
  assert.equal(stored.items.length, 2, "la ligne impossible est écartée");
  assert.deepEqual(stored.items[0], { productId: savon.id, name: savon.name, qty: 3, price: 1500, cost: savon.cost, listPrice: savon.price });
  assert.equal(stored.items[1].qty, 0.5);
  assert.equal(stored.total, 1500 * 3 + 750);
  assert.ok(Date.parse(stored.createdAt) <= Date.now() + 1000, "une date future devient l'heure du serveur");
});
