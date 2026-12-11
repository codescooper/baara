// Multi-boutiques, lot 1 : un propriétaire ouvre plusieurs boutiques, passe de l'une à
// l'autre, et chaque boutique garde ses propres données. Un cookie forgé n'ouvre rien.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-multi-"));
process.env.BAARA_DATA_DIR = dataDir;
const { env } = await import("../server/runtime.ts");
const shopsRoute = await import("../app/api/shops/route.ts");
const syncRoute = await import("../app/api/sync/route.ts");
const teamRoute = await import("../app/api/team/route.ts");
const overviewRoute = await import("../app/api/shops/overview/route.ts");
const transferRoute = await import("../app/api/shops/transfer/route.ts");
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;
type ShopList = { shops: Array<{ id: string; name: string; role: string; primary: boolean }>; activeId: string | null };

async function account(email: string, withShop = true) {
  const id = crypto.randomUUID(), salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, email, email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  if (withShop) await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(id, email, JSON.stringify({ shop: { name: "Cocody", currency: "XOF" }, products: [], sales: [], expenses: [], credits: [] }), new Date().toISOString()).run();
  return { id, token, use: () => { jar["baara-session"] = token; delete jar["baara-shop"]; } };
}

const json = (method: string, body: unknown) => new Request("http://localhost/api/shops", { method, headers: { "content-type": "application/json", origin: "http://localhost" }, body: JSON.stringify(body) });
const list = async () => await (await shopsRoute.GET()).json() as ShopList;
const cookieOf = (response: Response) => /baara-shop=([^;]+)/.exec(response.headers.get("set-cookie") || "")?.[1];
const syncUser = async () => (await (await syncRoute.GET(new Request("http://localhost/api/sync"))).json() as { user: { shopId: string; role: string }; snapshot: { shop: { name: string } | null } | null });

test("un propriétaire ouvre une 2e boutique, vide, et y bascule", async () => {
  const owner = await account("trois-magasins@fixture.test");
  owner.use();
  const created = await shopsRoute.POST(json("POST", { name: "Yopougon" }));
  assert.equal(created.status, 201);
  const shopId = cookieOf(created)!;
  assert.ok(shopId && shopId !== owner.id);
  jar["baara-shop"] = shopId;
  const listed = await list();
  assert.deepEqual(listed.shops.map((shop) => [shop.name, shop.role, shop.primary]), [["Cocody", "owner", true], ["Yopougon", "owner", false]]);
  assert.equal(listed.activeId, shopId);
  const inNewShop = await syncUser();
  assert.equal(inNewShop.user.shopId, shopId);
  assert.equal(inNewShop.user.role, "owner");
  assert.equal(inNewShop.snapshot?.shop, null, "la nouvelle boutique démarre vide (écran de création)");
  // Retour sur la première boutique : ses données n'ont pas bougé.
  const back = await shopsRoute.PUT(json("PUT", { shopId: owner.id }));
  assert.equal(cookieOf(back), owner.id);
  jar["baara-shop"] = owner.id;
  const first = await syncUser();
  assert.equal(first.user.shopId, owner.id);
  assert.equal(first.snapshot?.shop?.name, "Cocody");
});

test("une vente dans une boutique n'atterrit jamais dans l'autre", async () => {
  const owner = await account("deux-caisses@fixture.test");
  owner.use();
  const shopId = cookieOf(await shopsRoute.POST(json("POST", { name: "Marcory" })))!;
  jar["baara-shop"] = shopId;
  const version = (await (await syncRoute.GET(new Request("http://localhost/api/sync"))).json() as { updatedAt: string }).updatedAt;
  const put = await syncRoute.PUT(new Request("http://localhost/api/sync", {
    method: "PUT", headers: { "content-type": "application/json", "x-barafor-shop": shopId, "x-barafor-version": version },
    body: JSON.stringify({ shop: { name: "Marcory", currency: "XOF" }, products: [{ id: 1, name: "Écran", emoji: "", price: 15000, cost: 9000, stock: 4, min: 1, unit: "pièce" }], sales: [], expenses: [], credits: [] }),
  }));
  assert.equal(put.status, 200, await put.clone().text());
  // L'ancien onglet resté sur la première boutique est refusé, sans rien écrire.
  const stale = await syncRoute.PUT(new Request("http://localhost/api/sync", {
    method: "PUT", headers: { "content-type": "application/json", "x-barafor-shop": owner.id },
    body: JSON.stringify({ shop: { name: "Cocody", currency: "XOF" }, products: [], sales: [], expenses: [], credits: [] }),
  }));
  assert.equal(stale.status, 412);
  const payloads = await env.DB.prepare("SELECT owner_id, json_array_length(payload, '$.products') AS n FROM user_snapshots WHERE owner_id IN (?, ?)").bind(owner.id, shopId).all<{ owner_id: string; n: number }>();
  assert.deepEqual(Object.fromEntries(payloads.results.map((row) => [row.owner_id, row.n])), { [owner.id]: 0, [shopId]: 1 });
});

test("un cookie forgé vers la boutique d'un autre n'ouvre rien", async () => {
  const victim = await account("victime-multi@fixture.test");
  victim.use();
  const victimShop = cookieOf(await shopsRoute.POST(json("POST", { name: "Treichville" })))!;
  const intruder = await account("intrus-multi@fixture.test");
  intruder.use();
  jar["baara-shop"] = victimShop;
  const seen = await syncUser();
  assert.equal(seen.user.shopId, intruder.id, "l'intrus reste dans sa propre boutique");
  assert.equal((await shopsRoute.PUT(json("PUT", { shopId: victimShop }))).status, 403);
  assert.equal((await shopsRoute.PUT(json("PUT", { shopId: victim.id }))).status, 403);
});

test("5 boutiques au plus, et un nom lisible", async () => {
  const owner = await account("cinq-boutiques@fixture.test");
  owner.use();
  assert.equal((await shopsRoute.POST(json("POST", { name: " " }))).status, 400);
  for (const name of ["B2", "B3", "B4", "B5"]) assert.equal((await shopsRoute.POST(json("POST", { name }))).status, 201);
  assert.equal((await shopsRoute.POST(json("POST", { name: "B6" }))).status, 409);
  assert.equal((await list()).shops.length, 5);
});

test("un employé d'une 2e boutique y travaille avec son rôle", async () => {
  const owner = await account("patron-multi@fixture.test");
  owner.use();
  const shopId = cookieOf(await shopsRoute.POST(json("POST", { name: "Adjamé" })))!;
  const cashier = await account("caissier-adjame@fixture.test", false);
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'cashier', 'active', '{}', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
    .bind(crypto.randomUUID(), shopId, cashier.id, owner.id).run();
  cashier.use();
  const seen = await syncUser();
  assert.equal(seen.user.shopId, shopId);
  assert.equal(seen.user.role, "cashier");
  assert.deepEqual((await list()).shops.map((shop) => [shop.name, shop.role]), [["Adjamé", "cashier"]]);
});

const addToTeam = async (body: unknown): Promise<Response> => (await teamRoute.POST(new Request("http://localhost/api/team", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost" }, body: JSON.stringify(body) })))!;

test("lot 2 — un technicien de Cocody rejoint aussi Yopougon avec le même compte", async () => {
  const owner = await account("deux-equipes@fixture.test");
  owner.use();
  const created = await addToTeam({ name: "Koffi Technicien", email: "koffi-tech@fixture.test", role: "technician" });
  assert.equal(created.status, 201, await created.clone().text());
  const yopougon = cookieOf(await shopsRoute.POST(json("POST", { name: "Yopougon" })))!;
  jar["baara-shop"] = yopougon;
  const joined = await addToTeam({ name: "Koffi", email: "koffi-tech@fixture.test", role: "cashier" });
  assert.equal(joined.status, 201, await joined.clone().text());
  const body = await joined.json() as { existingAccount?: boolean; activation?: unknown; member: { name: string } };
  assert.equal(body.existingAccount, true);
  assert.equal(body.activation, undefined, "pas de nouveau mot de passe à envoyer");
  assert.equal(body.member.name, "Koffi Technicien");
  assert.equal((await addToTeam({ name: "Koffi", email: "koffi-tech@fixture.test", role: "cashier" })).status, 409, "pas deux fois dans la même boutique");
  // Côté employé : deux boutiques, un rôle par boutique.
  const koffi = await env.DB.prepare("SELECT id FROM local_users WHERE email = ?").bind("koffi-tech@fixture.test").first<{ id: string }>();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), koffi!.id, new Date(Date.now() + 86_400_000).toISOString()).run();
  jar["baara-session"] = token; delete jar["baara-shop"];
  const shops = (await list()).shops.map((shop) => [shop.id, shop.role]);
  assert.deepEqual(shops.map(([, role]) => role).sort(), ["cashier", "technician"]);
  assert.equal((await shopsRoute.PUT(json("PUT", { shopId: yopougon }))).status, 200);
  jar["baara-shop"] = yopougon;
  assert.deepEqual([(await syncUser()).user.shopId, (await syncUser()).user.role], [yopougon, "cashier"]);
  jar["baara-shop"] = owner.id;
  assert.deepEqual([(await syncUser()).user.shopId, (await syncUser()).user.role], [owner.id, "technician"]);
});

test("lot 2 — on ne rattache pas le compte d'un inconnu", async () => {
  await account("independant-lot2@fixture.test");
  const owner = await account("patron-lot2@fixture.test");
  owner.use();
  assert.equal((await addToTeam({ name: "Inconnu", email: "independant-lot2@fixture.test", role: "cashier" })).status, 409);
});

type Overview = { id: string; name: string; salesCount: number; salesTotal: number; cashTotal: number; creditDue: number; repairsOpen: number; repairsReady: number; lowStock: number };
const overview = async () => (await (await overviewRoute.GET()).json() as { shops: Overview[] }).shops;

test("lot 3 — le propriétaire voit ses magasins côte à côte, et seulement les siens", async () => {
  const owner = await account("vue-ensemble@fixture.test");
  owner.use();
  const yop = cookieOf(await shopsRoute.POST(json("POST", { name: "Yopougon" })))!;
  const today = new Date().toISOString();
  const archive = (shopId: string, id: string, total: number, method: string, cancelled = 0, at = today) =>
    env.DB.prepare("INSERT INTO shop_sales(owner_id, sale_id, created_at, cancelled, payload, updated_at) VALUES(?, ?, ?, ?, ?, ?)").bind(shopId, id, at, cancelled, JSON.stringify({ id, total, method, createdAt: at, items: [] }), at).run();
  await archive(owner.id, "BA-1", 10000, "Espèces");
  await archive(owner.id, "BA-2", 5000, "Mobile money");
  await archive(owner.id, "BA-3", 7000, "Espèces", 1);
  await archive(owner.id, "BA-4", 9000, "Espèces", 0, "2020-01-01T10:00:00.000Z");
  await archive(yop, "BA-5", 3000, "Espèces");
  await env.DB.prepare("UPDATE user_snapshots SET payload = ? WHERE owner_id = ?").bind(JSON.stringify({ shop: { name: "Cocody", currency: "XOF" }, products: [{ stock: 1, min: 2 }, { stock: 9, min: 2 }], credits: [{ amount: 8000, paid: 3000 }, { amount: 4000, paid: 0, cancelled: true }], sales: [], expenses: [] }), owner.id).run();
  const repair = (shopId: string, status: string) => env.DB.prepare("INSERT INTO bej_repairs(owner, id, token_hash, rev, payload, updated) VALUES(?, ?, ?, 1, ?, ?)").bind(shopId, crypto.randomUUID(), randomHex(16), JSON.stringify({ status }), today).run();
  await repair(yop, "reparation"); await repair(yop, "pret"); await repair(yop, "restitue");
  const rows = Object.fromEntries((await overview()).map((row) => [row.name, row]));
  assert.deepEqual(Object.keys(rows).sort(), ["Cocody", "Yopougon"]);
  assert.deepEqual([rows.Cocody.salesCount, rows.Cocody.salesTotal, rows.Cocody.cashTotal, rows.Cocody.creditDue, rows.Cocody.lowStock], [2, 15000, 10000, 5000, 1]);
  assert.deepEqual([rows.Yopougon.salesTotal, rows.Yopougon.repairsOpen, rows.Yopougon.repairsReady], [3000, 2, 1]);
  // Un employé de Yopougon ne voit aucun magasin dans la vue d'ensemble.
  const cashier = await account("caissier-vue@fixture.test", false);
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'cashier', 'active', '{}', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(crypto.randomUUID(), yop, cashier.id, owner.id).run();
  cashier.use();
  assert.deepEqual(await overview(), []);
});

const transfer = (body: unknown) => transferRoute.POST(new Request("http://localhost/api/shops/transfer", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost" }, body: JSON.stringify(body) }));
const productsOf = async (shopId: string) => JSON.parse((await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(shopId).first<{ payload: string }>())!.payload).products as Array<{ id: number; name: string; stock: number; qrId?: string }>;

test("lot 4 — transférer des écrans de Cocody à Yopougon, une seule fois, tracé des deux côtés", async () => {
  const owner = await account("transfert@fixture.test");
  owner.use();
  const yop = cookieOf(await shopsRoute.POST(json("POST", { name: "Yopougon" })))!;
  const qr = crypto.randomUUID();
  await env.DB.prepare("UPDATE user_snapshots SET payload = ? WHERE owner_id = ?").bind(JSON.stringify({ shop: { name: "Cocody", currency: "XOF" }, products: [{ id: 4, name: "Écran A12", emoji: "", price: 25000, cost: 15000, stock: 10, min: 2, unit: "pièce", qrId: qr }], sales: [], expenses: [], credits: [] }), owner.id).run();
  assert.equal((await transfer({ from: owner.id, to: yop, productId: 4, qty: 3, transferId: crypto.randomUUID() })).status, 409, "Yopougon n'est pas encore configurée");
  await env.DB.prepare("UPDATE user_snapshots SET payload = json_set(payload, '$.shop', json(?)) WHERE owner_id = ?").bind(JSON.stringify({ name: "Yopougon", currency: "XOF" }), yop).run();
  const id = crypto.randomUUID();
  const first = await transfer({ from: owner.id, to: yop, productId: 4, qty: 3, transferId: id });
  assert.equal(first.status, 200, await first.clone().text());
  assert.equal((await transfer({ from: owner.id, to: yop, productId: 4, qty: 3, transferId: id })).status, 200, "un double appui ne transfère pas deux fois");
  assert.equal((await transfer({ from: owner.id, to: yop, productId: 4, qty: 2, transferId: crypto.randomUUID() })).status, 200);
  assert.equal((await productsOf(owner.id))[0].stock, 5);
  const arrived = (await productsOf(yop))[0];
  assert.deepEqual([arrived.name, arrived.stock], ["Écran A12", 5]);
  assert.notEqual(arrived.qrId, qr, "le produit reçoit son propre QR dans l'autre magasin");
  assert.equal((await transfer({ from: owner.id, to: yop, productId: 4, qty: 50, transferId: crypto.randomUUID() })).status, 409, "pas plus que le stock");
  const audits = await env.DB.prepare("SELECT owner_id, reason FROM access_audit_events WHERE action = 'stock_adjusted' AND owner_id IN (?, ?) ORDER BY created_at").bind(owner.id, yop).all<{ owner_id: string; reason: string }>();
  assert.equal(audits.results.filter((row) => row.owner_id === owner.id).length, 2);
  assert.match(audits.results.find((row) => row.owner_id === yop)!.reason, /Transfert depuis Cocody · 3 pièce Écran A12/);
  // Personne ne peut tirer du stock d'un magasin qui ne lui appartient pas.
  const intruder = await account("pilleur@fixture.test");
  intruder.use();
  assert.equal((await transfer({ from: owner.id, to: intruder.id, productId: 4, qty: 1, transferId: crypto.randomUUID() })).status, 403);
  assert.equal((await productsOf(owner.id))[0].stock, 5);
});

test("facturation par magasin — la page Abonnement nomme le magasin et permet d'en changer", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync("app/abonnement/page.tsx", "utf8");
  assert.match(page, /\$\.shop\.name/, "le nom du magasin facturé est lu");
  assert.match(page, /subscriptions WHERE owner_id = \?/, "l'abonnement est celui du magasin ouvert");
  assert.equal((page.match(/<ShopSwitcher online compact \/>/g) || []).length, 2, "sélecteur pour le propriétaire et pour l'employé");
  assert.match(page, /n’est pas encore activée/, "un employé d'un magasin impayé n'est pas renvoyé en boucle vers la boutique");
});

test("atelier — le propriétaire peut passer un magasin « Commerce » en atelier de réparation", async () => {
  const { readFileSync } = await import("node:fs");
  const app = readFileSync("app/components/BaaraApp.tsx", "utf8");
  assert.match(app, /state\.role === "owner" && <><ShopSwitcher[^]*<ShopActivity shop=\{state\.shop\} onChange=\{state\.updateShop\} \/>/, "réglage réservé au propriétaire");
  const { isElectronicsWorkshop, electronicsActivity } = await import("../app/lib/establishment-models.ts");
  assert.ok(isElectronicsWorkshop(electronicsActivity));
  assert.match(readFileSync("app/components/ShopActivity.tsx", "utf8"), /value=\{electronicsActivity\}/);
});
