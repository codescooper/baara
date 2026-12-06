// Atelier ouvert à l'équipe : technicien et réception utilisent l'atelier avec le droit
// « Réparation / SAV », les pièces sortent du stock et le règlement entre en caisse.
// Vrais handlers, base temporaire, données fictives.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";
import { mergeSnapshots } from "../app/lib/merge.ts";

register("./helpers/next-resolve.mjs", import.meta.url);

const dataDir = await mkdtemp(join(tmpdir(), "barafort-atelier-"));
process.env.BAARA_DATA_DIR = dataDir;

const { env } = await import("../server/runtime.ts");
const repairs = await import("../app/api/bej-reparations/route.ts");
const syncRoute = await import("../app/api/sync/route.ts");

migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;
const actAs = (token: string) => { jar["baara-session"] = token; };

async function createUser(name: string, email: string) {
  const id = crypto.randomUUID(), salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)")
    .bind(id, name, email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)")
    .bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  return { id, token };
}
async function addMember(ownerId: string, userId: string, role: string, permissions?: Record<string, boolean>) {
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, ?, 'active', ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
    .bind(crypto.randomUUID(), ownerId, userId, role, permissions ? JSON.stringify(permissions) : null, ownerId).run();
}
const VERSION = "2026-12-06T08:00:00.000Z";
const shopCopy = () => ({
  shop: { name: "Atelier Test Zone 1", currency: "XOF", activity: "Vente et réparation électronique" },
  products: [
    { id: 1, name: "Écran test modèle A", price: 30000, cost: 18000, stock: 3, unit: "pièce" },
    { id: 2, name: "Coque test", price: 2000, cost: 500, stock: 10, unit: "pièce" },
  ],
  expenses: [], sales: [], credits: [],
});
const snapshot = async (ownerId: string) => {
  const row = await env.DB.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(ownerId).first<{ payload: string; updated_at: string }>();
  return { copy: JSON.parse(row!.payload), updatedAt: row!.updated_at };
};
type Reply = { repair: { id: string; rev: number; events: Array<{ actor: string }>; sale?: { amount: number } }; error: string; stock?: unknown };
const post = async (body: Record<string, unknown>) => {
  const response = await repairs.POST(new Request("http://localhost/api/bej-reparations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() as Reply };
};
async function validate(ownerId: string, repairId: string, phase: "reception" | "restitution", cycle: number) {
  await env.DB.prepare("INSERT OR IGNORE INTO workshop_device_links(owner, repair_id, device_ref, linked_at) VALUES(?, ?, ?, ?)").bind(ownerId, repairId, "APP-TEST-" + repairId.slice(0, 8), VERSION).run();
  await env.DB.prepare("INSERT INTO workshop_device_inspections(owner, repair_id, phase, cycle, revision, payload, updated_at, validated_at, validated_by, validator_label) VALUES(?, ?, ?, ?, 1, '{}', ?, ?, 'test', 'Test')")
    .bind(ownerId, repairId, phase, cycle, VERSION, VERSION).run();
}
async function move(repair: { id: string; rev: number }, status: string, extra: Record<string, unknown> = {}) {
  return post({ action: "statut", id: repair.id, rev: repair.rev, status, note: "", command: crypto.randomUUID(), ...extra });
}

test("technicien et réception utilisent l'atelier ; pièce sortie du stock ; règlement en caisse sans coût visible", async () => {
  const owner = await createUser("Propriétaire", "proprietaire@atelier.test");
  const tech = await createUser("Technicien", "technicien@atelier.test");
  const reception = await createUser("Accueil", "accueil@atelier.test");
  const seller = await createUser("Vendeur", "vendeur@atelier.test");
  await addMember(owner.id, tech.id, "technician");
  await addMember(owner.id, reception.id, "reception");
  await addMember(owner.id, seller.id, "seller");
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(owner.id, "proprietaire@atelier.test", JSON.stringify(shopCopy()), VERSION).run();

  // Un vendeur sans le droit « Réparation / SAV » reste à la porte.
  actAs(seller.token);
  assert.equal((await post({ action: "depot", id: crypto.randomUUID(), device: "Téléphone test", customer: "CLIENT-T1", reference: "", issue: "Écran cassé" })).status, 403);

  // La réception enregistre le dépôt.
  actAs(reception.token);
  const id = crypto.randomUUID();
  const deposit = await post({ action: "depot", id, device: "Téléphone test", customer: "CLIENT-T1", reference: "", issue: "Écran cassé" });
  assert.equal(deposit.status, 201);
  let repair = deposit.body.repair;
  assert.equal(repair.events[0].actor, "Accueil");

  // Le technicien diagnostique, chiffre, puis le client accepte.
  actAs(tech.token);
  for (const [status, extra] of [["diagnostic", {}], ["devis", { amount: 35000 }], ["accepte", {}]] as const) {
    const step = await move(repair, status, extra);
    assert.equal(step.status, 200, JSON.stringify(step.body));
    repair = step.body.repair;
  }
  // Une pièce introuvable ou en quantité insuffisante n'est pas sortie.
  assert.equal((await post({ action: "piece", id, rev: repair.rev, productId: 99, qty: 1, command: crypto.randomUUID() })).status, 400);
  assert.equal((await post({ action: "piece", id, rev: repair.rev, productId: 1, qty: 4, command: crypto.randomUUID() })).status, 409);

  const command = crypto.randomUUID();
  const used = await post({ action: "piece", id, rev: repair.rev, productId: 1, qty: 1, command });
  assert.equal(used.status, 200, JSON.stringify(used.body));
  assert.deepEqual(used.body.stock, { id: 1, name: "Écran test modèle A", stock: 2 });
  assert.equal(JSON.stringify(used.body).includes("18000"), false, "le prix d'achat ne sort jamais vers l'équipe");
  repair = used.body.repair;
  // Rejouer la même commande ne sort pas la pièce une seconde fois.
  const replay = await post({ action: "piece", id, rev: repair.rev - 1, productId: 1, qty: 1, command });
  assert.equal(replay.status, 200);
  let shop = await snapshot(owner.id);
  assert.equal(shop.copy.products[0].stock, 2);
  assert.ok(shop.updatedAt > VERSION, "la version de la boutique avance : les appareils fusionnent le changement");

  await validate(owner.id, id, "reception", 0);
  for (const status of ["reparation", "controle", "pret"]) {
    const step = await move(repair, status, status === "reparation" ? { note: "Écran remplacé" } : {});
    assert.equal(step.status, 200, JSON.stringify(step.body));
    repair = step.body.repair;
  }
  await validate(owner.id, id, "restitution", 1);

  // La réception n'a pas la caisse : elle ne peut pas encaisser la restitution.
  actAs(reception.token);
  const refused = await move(repair, "restitue", { amount: 35000, method: "Espèces" });
  assert.equal(refused.status, 403);
  assert.match(refused.body.error, /caisse/);

  // Le propriétaire restitue contre règlement : la vente entre en caisse avec le coût de la pièce.
  actAs(owner.token);
  assert.equal((await move(repair, "restitue", { amount: 35000, method: "Chèque" })).status, 400);
  const handed = await move(repair, "restitue", { amount: 35000, method: "Mobile money" });
  assert.equal(handed.status, 200, JSON.stringify(handed.body));
  assert.equal(handed.body.repair.sale?.amount, 35000);
  shop = await snapshot(owner.id);
  const sale = shop.copy.sales[0];
  assert.equal(sale.total, 35000);
  assert.equal(sale.method, "Mobile money");
  assert.equal(sale.items[0].cost, 18000);
  assert.equal(sale.repairId, id);
  const archived = await env.DB.prepare("SELECT sale_id FROM shop_sales WHERE owner_id = ?").bind(owner.id).all<{ sale_id: string }>();
  assert.deepEqual(archived.results.map((row) => row.sale_id), [sale.id], "la vente est dans l'historique des ventes");
  const receipt = await env.DB.prepare("SELECT total, payment_method FROM receipt_qr_catalog WHERE qr_token = ?").bind(sale.qrToken).first<{ total: number; payment_method: string }>();
  assert.deepEqual({ ...receipt }, { total: 35000, payment_method: "Mobile money" });
});

test("un appareil hors ligne fusionne la pièce et la vente de l'atelier sans conflit ni double comptage", async () => {
  const owner = await createUser("Propriétaire 2", "proprietaire2@atelier.test");
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(owner.id, "proprietaire2@atelier.test", JSON.stringify(shopCopy()), VERSION).run();
  actAs(owner.token);
  const base = (await snapshot(owner.id)).copy;
  // Pendant ce temps, la caisse vend une coque hors ligne.
  const local = { ...base, products: base.products.map((p: { id: number; stock: number }) => p.id === 2 ? { ...p, stock: 9 } : p),
    sales: [{ id: "BA-LOCAL", items: [{ productId: 2, name: "Coque test", qty: 1, price: 2000 }], total: 2000, method: "Espèces", date: "", createdAt: VERSION }] };
  const id = crypto.randomUUID();
  let repair = (await post({ action: "depot", id, device: "Tablette test", customer: "CLIENT-T2", reference: "", issue: "Ne charge plus" })).body.repair;
  for (const [status, extra] of [["diagnostic", {}], ["devis", { amount: 5000 }], ["accepte", {}]] as const) repair = (await move(repair, status, extra)).body.repair;
  assert.equal((await post({ action: "piece", id, rev: repair.rev, productId: 1, qty: 1, command: crypto.randomUUID() })).status, 200);
  const cloud = await snapshot(owner.id);
  const merged = mergeSnapshots(base, local, cloud.copy);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.state.products.find((p) => p.id === 1)?.stock, 2, "la pièce de l'atelier reste sortie");
  assert.equal(merged.state.products.find((p) => p.id === 2)?.stock, 9, "la vente hors ligne reste comptée");
  // Le serveur accepte la copie fusionnée envoyée avec sa version.
  const saved = await syncRoute.PUT(new Request("http://localhost/api/sync", { method: "PUT", headers: { "content-type": "application/json", "x-barafor-shop": owner.id, "x-barafor-version": cloud.updatedAt }, body: JSON.stringify(merged.state) }));
  assert.equal(saved.status, 200);
  assert.equal((await snapshot(owner.id)).copy.products[0].stock, 2);
});
