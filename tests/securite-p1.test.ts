// Sécurité P1 (AUDIT P1-7, P1-8, P1-9) : redirection après connexion, blocage ciblé d'un
// compte, faux reçu « vérifié » et fausse vente dans le journal.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";
import { safeReturnPath } from "../app/lib/oauth-utils.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-securite-"));
process.env.BAARA_DATA_DIR = dataDir;
process.env.BAARA_TRUST_PROXY_IP = "true";
const { env } = await import("../server/runtime.ts");
const { addressGroup } = await import("../app/lib/local-auth.ts");
const loginRoute = await import("../app/api/auth/login/route.ts");
const receiptsRoute = await import("../app/api/receipts/route.ts");
const eventsRoute = await import("../app/api/events/route.ts");
const logoutRoute = await import("../app/api/auth/logout/route.ts");
const { localSessionCookie, readSessionToken, sessionCookieName } = await import("../app/lib/local-auth.ts");
const nextConfig = (await import("../next.config.ts")).default;
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;

async function user(name: string, email: string) {
  const id = crypto.randomUUID(), salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, name, email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(id, email, JSON.stringify({ shop: { name: "Boutique", currency: "XOF" }, products: [], sales: [], expenses: [], credits: [] }), new Date().toISOString()).run();
  return { id, token };
}

test("P1-7 — seule une adresse de ce site est acceptée après la connexion", () => {
  for (const evil of ["/\\evil.com", "//evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "evil.com", "", null]) {
    assert.equal(safeReturnPath(evil), "/boutique", JSON.stringify(evil));
  }
  assert.equal(safeReturnPath("/boutique?view=equipe"), "/boutique?view=equipe");
  assert.equal(safeReturnPath("/administration"), "/administration");
});

test("P1-8 — une même box IPv6 compte pour une seule adresse", () => {
  assert.equal(addressGroup("2001:db8:1:2:aaaa::1"), addressGroup("2001:db8:1:2:bbbb:cccc:dddd:2"));
  assert.notEqual(addressGroup("2001:db8:1:2::1"), addressGroup("2001:db8:1:3::1"));
  assert.equal(addressGroup("::ffff:10.0.0.7"), "10.0.0.7");
  assert.equal(addressGroup("10.0.0.7"), "10.0.0.7");
});

const login = (email: string, password: string, address: string) => loginRoute.POST(new Request("http://localhost/api/auth/login", {
  method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "x-forwarded-for": address }, body: JSON.stringify({ email, password }),
}));

test("P1-8 — quatre adresses ne bloquent plus le vrai propriétaire", async () => {
  const email = "proprietaire-p18@fixture.test";
  await user("Propriétaire", email);
  // 4 adresses × 5 erreurs : le plafond du compte (20) est atteint.
  for (const address of ["10.1.0.1", "10.1.0.2", "10.1.0.3", "10.1.0.4"]) {
    for (let i = 0; i < 5; i++) assert.equal((await login(email, "mauvais", address)).status, 401);
  }
  // Depuis chez lui, le bon mot de passe passe ; un mauvais reste refusé sans indice.
  assert.equal((await login(email, "mauvais", "10.9.9.9")).status, 429);
  assert.equal((await login(email, "motdepasse123", "10.9.9.9")).status, 200);
  // L'adresse qui vient d'enchaîner les erreurs reste bloquée, même avec le bon mot de passe.
  for (let i = 0; i < 5; i++) await login(email, "mauvais", "10.3.0.1");
  assert.equal((await login(email, "motdepasse123", "10.3.0.1")).status, 429);
});

const sale = (over: Record<string, unknown> = {}) => ({ id: `BA-T-${randomHex(4).toUpperCase()}`, qrToken: crypto.randomUUID(), total: 5000, method: "Espèces", date: "", createdAt: new Date().toISOString(), items: [{ name: "Riz", qty: 2, price: 2500 }], ...over });
const archive = (ownerId: string, s: ReturnType<typeof sale>) => env.DB.prepare("INSERT INTO shop_sales(owner_id, sale_id, created_at, cancelled, payload, updated_at) VALUES(?, ?, ?, 0, ?, ?)").bind(ownerId, s.id, s.createdAt, JSON.stringify(s), s.createdAt).run();
const publish = (ownerId: string, receipt: unknown) => receiptsRoute.POST(new Request("http://localhost/api/receipts", {
  method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "x-barafor-shop": ownerId }, body: JSON.stringify({ receipt, shop: { name: "Boutique", currency: "XOF" } }),
}));
const catalogRow = (token: string) => env.DB.prepare("SELECT total, items_json FROM receipt_qr_catalog WHERE qr_token = ?").bind(token).first<{ total: number; items_json: string }>();

test("P1-9 — un reçu public est recopié depuis la vente archivée, jamais depuis le téléphone", async () => {
  const owner = await user("Vendeur", "vendeur-p19@fixture.test");
  jar["baara-session"] = owner.token;
  // Aucune vente derrière : rien n'est publié, la synchro s'en chargera si la vente existe.
  const ghost = sale();
  const pending = await publish(owner.id, ghost);
  assert.equal(pending.status, 202);
  assert.equal(await catalogRow(ghost.qrToken), null);
  // Vraie vente, total gonflé par le téléphone : le reçu garde le montant archivé.
  const real = sale();
  await archive(owner.id, real);
  assert.equal((await publish(owner.id, { ...real, total: 900000, items: [{ name: "Télévision", qty: 1, price: 900000 }] })).status, 200);
  const row = await catalogRow(real.qrToken);
  assert.equal(row?.total, 5000);
  assert.match(String(row?.items_json), /Riz/);
  // Le QR d'une autre vente ne peut pas être collé sur cette vente.
  assert.equal((await publish(owner.id, { ...real, qrToken: crypto.randomUUID() })).status, 409);
});

const postEvent = (ownerId: string, body: unknown) => eventsRoute.POST(new Request("http://localhost/api/events", {
  method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "x-barafor-shop": ownerId }, body: JSON.stringify(body),
}));

test("P1-9 — une vente du journal est liée à une vraie vente, une seule fois", async () => {
  const owner = await user("Vendeur 2", "vendeur2-p19@fixture.test");
  jar["baara-session"] = owner.token;
  assert.equal((await postEvent(owner.id, { eventType: "sale", label: "Vente libre", amount: 1_000_000, metadata: {} })).status, 400);
  const real = sale();
  await archive(owner.id, real);
  const first = await postEvent(owner.id, { eventType: "sale", label: "n'importe quoi", amount: 1_000_000, metadata: { saleId: real.id } });
  assert.equal(first.status, 201);
  const replay = await postEvent(owner.id, { eventType: "sale", label: "Vente", amount: 1, metadata: { saleId: real.id } });
  assert.equal((await replay.json() as { reference: string }).reference, (await first.json() as { reference: string }).reference);
  const rows = await env.DB.prepare("SELECT label, amount FROM transaction_events WHERE owner_id = ? AND event_type = 'sale'").bind(owner.id).all<{ label: string; amount: number }>();
  assert.deepEqual(rows.results.map((r) => ({ ...r })), [{ label: `Vente ${real.id}`, amount: 5000 }]);
  // Une vente jamais reçue par le serveur est signalée dans le journal.
  await postEvent(owner.id, { eventType: "sale", label: "Vente", amount: 777, metadata: { saleId: "BA-INCONNUE" } });
  const journal = await (await eventsRoute.GET(new Request("http://localhost/api/events"))).json() as { events: Array<{ label: string; metadata?: { saleUnconfirmed?: boolean } }> };
  assert.equal(journal.events.find((e) => e.label === "Vente BA-INCONNUE")?.metadata?.saleUnconfirmed, true);
  assert.equal(journal.events.find((e) => e.label === `Vente ${real.id}`)?.metadata?.saleUnconfirmed, undefined);
});

test("P1-12 — une dépense rejouée après une coupure n'est notée qu'une fois, à sa vraie date", async () => {
  const owner = await user("Rejeu", "rejeu-p112@fixture.test");
  jar["baara-session"] = owner.token;
  const clientRef = crypto.randomUUID();
  const occurredAt = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const body = { eventType: "expense", label: "Transport", amount: 2500, metadata: {}, clientRef, occurredAt };
  const first = await postEvent(owner.id, body);
  assert.equal(first.status, 201, await first.clone().text());
  const again = await postEvent(owner.id, body);
  assert.equal(again.status, 200);
  assert.equal((await again.json() as { reference: string }).reference, (await first.json() as { reference: string }).reference);
  const rows = await env.DB.prepare("SELECT created_at FROM transaction_events WHERE owner_id = ? AND event_type = 'expense'").bind(owner.id).all<{ created_at: string }>();
  assert.equal(rows.results.length, 1);
  assert.equal(rows.results[0].created_at, occurredAt.slice(0, 19).replace("T", " "), "la date de l'opération, pas celle de l'envoi");
  // Une date future ou très ancienne n'est pas crue.
  await postEvent(owner.id, { ...body, clientRef: crypto.randomUUID(), occurredAt: "2001-01-01T00:00:00Z" });
  const latest = await env.DB.prepare("SELECT created_at FROM transaction_events WHERE owner_id = ? AND event_type = 'expense' ORDER BY id DESC LIMIT 1").bind(owner.id).first<{ created_at: string }>();
  assert.ok(latest!.created_at > "2026", latest!.created_at);
});

test("P1-12 — en production le cookie de session porte le préfixe __Host-, l'ancien reste lu", () => {
  const previous = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  try {
    assert.equal(sessionCookieName(), "__Host-baara-session");
    const cookie = localSessionCookie("abc");
    assert.match(cookie, /^__Host-baara-session=abc; HttpOnly; Path=\/; SameSite=Strict; Max-Age=\d+; Secure$/);
    assert.doesNotMatch(cookie, /Domain=/i, "__Host- interdit Domain");
    const store = (values: Record<string, string>) => ({ get: (name: string) => values[name] === undefined ? undefined : { value: values[name] } });
    assert.equal(readSessionToken(store({ "baara-session": "ancien" })), "ancien", "une session ouverte avant reste valide");
    assert.equal(readSessionToken(store({ "baara-session": "ancien", "__Host-baara-session": "nouveau" })), "nouveau");
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = previous;
  }
});

test("P1-12 — la déconnexion efface l'ancien et le nouveau cookie, et ferme les deux sessions", async () => {
  const owner = await user("Sortie", "sortie-p112@fixture.test");
  jar["baara-session"] = owner.token;
  const response = await logoutRoute.POST(new Request("http://localhost/api/auth/logout", { method: "POST", headers: { origin: "http://localhost" } }));
  assert.equal(response.status, 303);
  assert.ok(response.headers.getSetCookie().every((cookie) => cookie.includes("Max-Age=0")));
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM local_sessions WHERE user_id = ?").bind(owner.id).first<{ n: number }>();
  assert.equal(left!.n, 0);
  delete jar["baara-session"];
});

test("P1-12 — HSTS et une politique de contenu stricte sur toutes les pages", async () => {
  const rules = await nextConfig.headers!();
  const headers = Object.fromEntries(rules[0].headers.map((header) => [header.key, header.value]));
  assert.equal(headers["Strict-Transport-Security"], "max-age=31536000");
  const csp = headers["Content-Security-Policy"];
  for (const directive of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) assert.ok(csp.includes(directive), directive);
});
