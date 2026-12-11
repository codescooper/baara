// Performance P1 (AUDIT P1-6, P1-10, P1-11) : la synchro ne réécrit que les produits
// modifiés, l'audit de stock ignore les ventes, le cache du service worker est versionné.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-perf-"));
process.env.BAARA_DATA_DIR = dataDir;
const { env } = await import("../server/runtime.ts");
const syncRoute = await import("../app/api/sync/route.ts");
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;
type Product = { id: number; name: string; emoji: string; price: number; cost: number; stock: number; min: number; unit: string; qrId: string };
type Sale = { id: string; qrToken: string; total: number; method: string; date: string; createdAt: string; items: Array<{ productId: number; name: string; qty: number; price: number }> };

async function owner(email: string) {
  const id = crypto.randomUUID(), salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, "Propriétaire", email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  jar["baara-session"] = token;
  let version: string | null = null;
  const push = async (products: Product[], sales: Sale[] = []) => {
    const response = await syncRoute.PUT(new Request("http://localhost/api/sync", {
      method: "PUT",
      headers: { "content-type": "application/json", "x-barafor-shop": id, ...(version ? { "x-barafor-version": version } : {}) },
      body: JSON.stringify({ shop: { name: "Boutique", currency: "XOF" }, products, sales, expenses: [], credits: [] }),
    }));
    assert.equal(response.status, 200, await response.clone().text());
    version = (await response.json() as { updatedAt: string }).updatedAt;
  };
  return { id, push };
}

const product = (id: number, over: Partial<Product> = {}): Product => ({ id, name: `Produit ${id}`, emoji: "", price: 1000, cost: 600, stock: 10, min: 1, unit: "pièce", qrId: crypto.randomUUID(), ...over });
const sale = (items: Sale["items"]): Sale => ({ id: `BA-P-${randomHex(4)}`, qrToken: crypto.randomUUID(), total: items.reduce((sum, item) => sum + item.qty * item.price, 0), method: "Espèces", date: "", createdAt: new Date().toISOString(), items });
const catalog = (ownerId: string) => env.DB.prepare("SELECT product_id, product_name, price, active FROM product_qr_catalog WHERE owner_id = ? ORDER BY product_id").bind(ownerId).all<{ product_id: number; product_name: string; price: number; active: number }>().then((rows) => rows.results.map((row) => ({ ...row })));

test("P1-6 — une vente ne réécrit pas le catalogue ; seuls les produits modifiés le sont", async () => {
  const shop = await owner("catalogue-p16@fixture.test");
  const [a, b, c] = [product(1), product(2), product(3)];
  await shop.push([a, b, c]);
  assert.equal((await catalog(shop.id)).filter((row) => row.active).length, 3);
  // Marqueur : si la synchro réécrivait tout, ce nom serait écrasé.
  await env.DB.prepare("UPDATE product_qr_catalog SET product_name = 'non réécrit' WHERE owner_id = ? AND product_id = 1").bind(shop.id).run();
  await shop.push([{ ...a, stock: 9 }, b, c], [sale([{ productId: 1, name: a.name, qty: 1, price: 1000 }])]);
  assert.equal((await catalog(shop.id))[0].product_name, "non réécrit", "une vente ne touche pas le catalogue");
  // Prix changé sur 2, produit 3 retiré : seuls eux bougent.
  await shop.push([{ ...a, stock: 9 }, { ...b, price: 1500 }]);
  const rows = await catalog(shop.id);
  assert.deepEqual(rows.map((row) => [row.product_id, row.product_name, row.price, row.active]), [[1, "non réécrit", 1000, 1], [2, "Produit 2", 1500, 1], [3, "Produit 3", 1000, 0]]);
});

test("P1-6 — un catalogue incomplet (ancien plafond de 500) est réparé d'un coup", async () => {
  const shop = await owner("catalogue-plein-p16@fixture.test");
  const products = Array.from({ length: 520 }, (_, index) => product(index + 1));
  await shop.push(products);
  assert.equal((await catalog(shop.id)).filter((row) => row.active).length, 520);
  await env.DB.prepare("UPDATE product_qr_catalog SET active = 0 WHERE owner_id = ? AND product_id > 500").bind(shop.id).run();
  await shop.push(products.map((item, index) => index === 0 ? { ...item, stock: 9 } : item));
  assert.equal((await catalog(shop.id)).filter((row) => row.active).length, 520);
});

const stockAudits = (ownerId: string) => env.DB.prepare("SELECT after_json FROM access_audit_events WHERE owner_id = ? AND action = 'stock_adjusted'").bind(ownerId).all<{ after_json: string }>().then((rows) => rows.results.map((row) => JSON.parse(row.after_json)));

test("P1-10 — une vente ne crée pas d'audit « Stock ajusté », une vraie correction si", async () => {
  const shop = await owner("stock-p110@fixture.test");
  const riz = product(1, { name: "Riz", stock: 10 });
  await shop.push([riz]);
  await shop.push([{ ...riz, stock: 8 }], [sale([{ productId: 1, name: "Riz", qty: 2, price: 1000 }])]);
  assert.deepEqual(await stockAudits(shop.id), [], "la vente explique toute la baisse");
  // Vente de 1, mais le stock baisse de 4 : 3 manquent.
  await shop.push([{ ...riz, stock: 4 }], [sale([{ productId: 1, name: "Riz", qty: 1, price: 1000 }])]);
  const audits = await stockAudits(shop.id);
  assert.equal(audits.length, 1);
  assert.deepEqual(audits[0], [{ product: "Riz", before: 8, after: 4, delta: -3, sales: -1 }]);
});

test("P1-11 — le cache du service worker change à chaque version", async () => {
  const sw = await readFile(resolve("public/sw.js"), "utf8");
  assert.doesNotMatch(sw, /const CACHE = "baara-v\d+"/, "plus de nom de cache figé");
  assert.match(sw, /searchParams\.get\("v"\)/);
  assert.match(sw, /k !== CACHE/, "l'activation supprime les anciens caches");
  const hook = await readFile(resolve("app/hooks/useBaaraState.ts"), "utf8");
  assert.match(hook, /sw\.js\?v=/);
  assert.match(hook, /storage\?\.persist/);
});
