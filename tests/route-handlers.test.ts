// A5 — route-level tests (AUDIT D4): these execute the real handlers against a temporary
// database with synthetic fixtures, instead of asserting on file text. Nothing here
// touches production, secrets, payments or real customer data.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";

register("./helpers/next-resolve.mjs", import.meta.url);

const dataDir = await mkdtemp(join(tmpdir(), "barafort-routes-"));
process.env.BAARA_DATA_DIR = dataDir;

const { env } = await import("../server/runtime.ts");
const syncRoute = await import("../app/api/sync/route.ts");
const loginRoute = await import("../app/api/auth/login/route.ts");
const registerRoute = await import("../app/api/auth/register/route.ts");
const imageRoute = await import("../app/api/product-images/route.ts");
const shopCreateRoute = await import("../app/api/shop/create/route.ts");
const salesRoute = await import("../app/api/sales/route.ts");

migrate(env.DB, resolve("drizzle"));

test.after(async () => {
  env.DB.close();
  await rm(dataDir, { recursive: true, force: true });
});

const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;
const actAs = (token: string | null) => {
  if (token) jar["baara-session"] = token;
  else delete jar["baara-session"];
};

const TEMP_PASSWORDS: Record<string, string> = {};

async function createUser(name: string, email: string, password = "motdepasse123") {
  const id = crypto.randomUUID();
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  await env.DB.prepare(
    "INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
  ).bind(id, name, email, passwordHash, salt).run();
  TEMP_PASSWORDS[email] = password;
  return id;
}

async function sessionFor(userId: string) {
  const token = randomHex(32);
  await env.DB.prepare(
    "INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)",
  ).bind(await hashSessionToken(token), userId, new Date(Date.now() + 86_400_000).toISOString()).run();
  return token;
}

async function addMember(shopOwnerId: string, userId: string, role: string, status: string) {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, created_by, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
  ).bind(id, shopOwnerId, userId, role, status, shopOwnerId).run();
  return id;
}

async function seedSnapshot(ownerId: string, ownerEmail: string, payload: unknown, updatedAt: string) {
  await env.DB.prepare(
    "INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
  ).bind(ownerId, ownerEmail, JSON.stringify(payload), updatedAt).run();
}

const snapshotOf = async (ownerId: string) =>
  await env.DB.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(ownerId).first<{ payload: string; updated_at: string }>();

const jsonRequest = (url: string, method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

const shopPayload = (name: string) => ({
  shop: { name, currency: "XOF" },
  products: [{ id: 1, name: "Riz", price: 1000, unit: "sac", qrId: crypto.randomUUID() }],
  expenses: [],
  sales: [],
  credits: [],
});

test("A1 — GET /api/sync: anonyme 401, membre suspendu 403 sans acces a la boutique qui l'a suspendu", async () => {
  const ownerId = await createUser("Proprietaire", "owner-suspend@fixture.test");
  const memberId = await createUser("Membre", "membre-suspend@fixture.test");
  await addMember(ownerId, memberId, "cashier", "suspended");
  await seedSnapshot(ownerId, "owner-suspend@fixture.test", shopPayload("Boutique du proprietaire"), "2026-09-27T01:00:00.000Z");

  actAs(null);
  const anonymous = await syncRoute.GET();
  assert.equal(anonymous.status, 401);

  actAs(await sessionFor(memberId));
  const refused = await syncRoute.GET();
  assert.equal(refused.status, 403);
  const body = await refused.json() as { code?: string; error?: string; snapshot?: unknown };
  assert.equal(body.code, "member_suspended");
  assert.match(String(body.error), /suspendu/);
  assert.equal(body.snapshot, undefined, "aucune donnee de la boutique ne doit fuiter");
});

test("A1 — PUT /api/sync: un membre suspendu n'ecrit pas et le snapshot du proprietaire reste intact", async () => {
  const ownerId = await createUser("Proprietaire 2", "owner2@fixture.test");
  const memberId = await createUser("Membre 2", "membre2@fixture.test");
  await addMember(ownerId, memberId, "manager", "suspended");
  await seedSnapshot(ownerId, "owner2@fixture.test", shopPayload("Boutique protegee"), "2026-09-27T02:00:00.000Z");

  actAs(await sessionFor(memberId));
  const refused = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", shopPayload("Boutique volee"), { "x-barafor-shop": ownerId, "x-barafor-version": "2026-09-27T02:00:00.000Z" }));
  assert.equal(refused.status, 403);

  const stored = await snapshotOf(ownerId);
  assert.match(String(stored?.payload), /Boutique protegee/);
  assert.equal(stored?.updated_at, "2026-09-27T02:00:00.000Z");
});

test("A1 — un membre suspendu qui possede sa propre boutique garde l'acces a la sienne", async () => {
  const ownerId = await createUser("Proprietaire 3", "owner3@fixture.test");
  const memberId = await createUser("Membre 3", "membre3@fixture.test");
  await addMember(ownerId, memberId, "cashier", "suspended");
  await seedSnapshot(ownerId, "owner3@fixture.test", shopPayload("Boutique tierce"), "2026-09-27T03:00:00.000Z");
  await seedSnapshot(memberId, "membre3@fixture.test", shopPayload("Ma boutique independante"), "2026-09-27T03:30:00.000Z");

  actAs(await sessionFor(memberId));
  const response = await syncRoute.GET();
  assert.equal(response.status, 200);
  const body = await response.json() as { user?: { role?: string }; snapshot?: { shop?: { name?: string } } };
  assert.equal(body.user?.role, "owner");
  assert.equal(body.snapshot?.shop?.name, "Ma boutique independante");
});

test("A1 — un membre suspendu peut ouvrir explicitement sa propre boutique (POST /api/shop/create)", async () => {
  const ownerId = await createUser("Proprietaire 4", "owner4@fixture.test");
  const memberId = await createUser("Membre 4", "membre4@fixture.test");
  await addMember(ownerId, memberId, "seller", "suspended");
  await seedSnapshot(ownerId, "owner4@fixture.test", shopPayload("Boutique d'origine"), "2026-09-27T04:00:00.000Z");

  actAs(await sessionFor(memberId));
  assert.equal((await syncRoute.GET()).status, 403);

  const created = await shopCreateRoute.POST(new Request("http://localhost/api/shop/create", { method: "POST" }));
  assert.equal(created.status, 201);
  const createdBody = await created.json() as { ok?: boolean; ownerId?: string };
  assert.equal(createdBody.ownerId, memberId);

  const after = await syncRoute.GET();
  assert.equal(after.status, 200);
  const body = await after.json() as { snapshot?: { shop?: unknown }; user?: { role?: string } };
  assert.equal(body.user?.role, "owner");
  assert.equal(body.snapshot?.shop, null, "la nouvelle boutique demarre vide, pas avec les donnees du proprietaire");

  const untouched = await snapshotOf(ownerId);
  assert.match(String(untouched?.payload), /Boutique d'origine/);
});

test("stock caisse — une correction importante n'est pas appliquée, sans bloquer la synchronisation ni les ventes", async () => {
  const ownerId = await createUser("Proprietaire stock", "owner-stock-limit@fixture.test");
  const cashierId = await createUser("Caissiere stock", "cashier-stock-limit@fixture.test");
  await addMember(ownerId, cashierId, "cashier", "active");
  const version = "2026-09-27T04:30:00.000Z";
  const initial = { ...shopPayload("Boutique stock"), products: [{ ...shopPayload("x").products[0], stock: 20 }] };
  await seedSnapshot(ownerId, "owner-stock-limit@fixture.test", initial, version);
  actAs(await sessionFor(cashierId));

  // A sale and a too-large correction in the same copy (e.g. two offline corrections
  // of +8 and +5): the sale is kept, the stock only follows the sale, the phone is told.
  const sale = { id: "BA-STOCK-LIMIT", qrToken: crypto.randomUUID(), total: 2000, method: "Espèces", createdAt: new Date().toISOString(), items: [{ productId: 1, name: "Riz", qty: 2, price: 1000 }] };
  const excessive = { ...initial, products: [{ ...initial.products[0], stock: 31 }], sales: [sale] };
  const limited = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", excessive, { "x-barafor-shop": ownerId, "x-barafor-version": version }));
  assert.equal(limited.status, 200);
  const body = await limited.json() as { corrected?: string[]; updatedAt: string };
  assert.deepEqual(body.corrected, ["Riz"]);
  const stored = JSON.parse(String((await snapshotOf(ownerId))?.payload)) as { products: Array<{ stock: number }>; sales: Array<{ id: string }> };
  assert.equal(stored.products[0].stock, 18, "seule la vente de 2 est déduite");
  assert.deepEqual(stored.sales.map((row) => row.id), ["BA-STOCK-LIMIT"]);

  const sale2 = { ...sale, id: "BA-STOCK-LIMIT-2", qrToken: crypto.randomUUID(), items: [{ productId: 1, name: "Riz", qty: 15, price: 1000 }], total: 15000 };
  const afterSale = { ...initial, products: [{ ...initial.products[0], stock: 3 }], sales: [sale2, sale] };
  const accepted = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", afterSale, { "x-barafor-shop": ownerId, "x-barafor-version": body.updatedAt }));
  assert.equal(accepted.status, 200, "la baisse automatique correspondant à la vente ne doit pas être traitée comme une correction manuelle");
  assert.equal((await accepted.json() as { corrected?: string[] }).corrected, undefined);
});

test("A3 — deux clients simules: 409 explicite avec version serveur, puis ecriture acceptee, sans ecrasement silencieux", async () => {
  const ownerId = await createUser("Proprietaire 5", "owner5@fixture.test");
  const v1 = "2026-09-27T05:00:00.000Z";
  await seedSnapshot(ownerId, "owner5@fixture.test", shopPayload("Etat initial"), v1);
  actAs(await sessionFor(ownerId));

  // Client A synchronise avec la version connue.
  const clientA = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", shopPayload("Etat du client A"), { "x-barafor-shop": ownerId, "x-barafor-version": v1 }));
  assert.equal(clientA.status, 200);
  const v2 = (await clientA.json() as { updatedAt?: string }).updatedAt;
  assert.ok(v2 && v2 !== v1);

  // Client B arrive avec une version perimee: refus explicite, version serveur incluse.
  const stale = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", shopPayload("Etat du client B"), { "x-barafor-shop": ownerId, "x-barafor-version": v1 }));
  assert.equal(stale.status, 409);
  const conflict = await stale.json() as { conflict?: boolean; updatedAt?: string; snapshot?: { shop?: { name?: string } } };
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.updatedAt, v2);
  assert.equal(conflict.snapshot?.shop?.name, "Etat du client A");
  assert.equal((await snapshotOf(ownerId))?.updated_at, v2, "le refus ne modifie rien cote serveur");

  // Sans en-tete de version, un client perime ne peut plus ecraser la boutique.
  const noVersion = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", shopPayload("Ecrasement silencieux"), { "x-barafor-shop": ownerId }));
  assert.equal(noVersion.status, 409);
  assert.equal((await snapshotOf(ownerId))?.updated_at, v2);

  // Client B reprend apres avoir adopte la version du serveur: ecriture acceptee.
  const resolved = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", shopPayload("Etat du client B"), { "x-barafor-shop": ownerId, "x-barafor-version": String(v2) }));
  assert.equal(resolved.status, 200);
  const final = (await resolved.json() as { updatedAt?: string }).updatedAt;
  assert.ok(final && final !== v2);
});

test("A2 — connexion: les echecs visant une adresse depuis une IP ne bloquent ni une autre IP ni les autres comptes", async (t) => {
  process.env.BAARA_TRUST_PROXY_IP = "true";
  t.after(() => { delete process.env.BAARA_TRUST_PROXY_IP; });

  const victimEmail = "victime@fixture.test";
  const otherEmail = "autre@fixture.test";
  await createUser("Victime", victimEmail);
  await createUser("Autre", otherEmail);

  const attempt = (email: string, password: string, ip: string) =>
    loginRoute.POST(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ email, password }),
    }));

  for (let index = 0; index < 5; index += 1) {
    const failed = await attempt(victimEmail, "mauvais-mot-de-passe", "203.0.113.9");
    assert.equal(failed.status, 401);
  }

  const attackerAgain = await attempt(victimEmail, "mauvais-mot-de-passe", "203.0.113.9");
  assert.equal(attackerAgain.status, 429);
  assert.equal(attackerAgain.headers.get("retry-after"), "900");
  assert.match(String((await attackerAgain.json() as { error?: string }).error), /Trop de tentatives/);

  // Le compte vise reste utilisable depuis sa propre adresse (le verrou est la paire compte+adresse).
  const legitimate = await attempt(victimEmail, TEMP_PASSWORDS[victimEmail], "198.51.100.7");
  assert.equal(legitimate.status, 200);
  assert.match(String(legitimate.headers.get("set-cookie")), /baara-session=/);

  // Un autre compte depuis l'adresse attaquante n'est pas bloque.
  const otherAccount = await attempt(otherEmail, TEMP_PASSWORDS[otherEmail], "203.0.113.9");
  assert.equal(otherAccount.status, 200);
});

test("A2 — inscription: dix creations reussies ne bloquent pas la onzieme (aucun succes ne compte)", async () => {
  const before = await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_rate_limits").first<{ n: number }>();
  const responses: number[] = [];
  for (let index = 1; index <= 11; index += 1) {
    const response = await registerRoute.POST(jsonRequest("http://localhost/api/auth/register", "POST", {
      name: `Commercant ${index}`,
      email: `inscription-${index}@fixture.test`,
      password: "motdepasse123",
    }, { "x-forwarded-for": "203.0.113.50" }));
    responses.push(response.status);
  }
  assert.deepEqual(responses, Array(11).fill(201));

  const counters = await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_rate_limits").first<{ n: number }>();
  assert.equal(Number(counters?.n), Number(before?.n), "les inscriptions reussies ne doivent alimenter aucun compteur");
});

test("A4 — upload: le corps est refuse des qu'il depasse le plafond, sans mise en memoire complete", async () => {
  const ownerId = await createUser("Proprietaire 6", "owner6@fixture.test");
  actAs(await sessionFor(ownerId));

  let chunks = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunks += 1;
      if (chunks > 8) { controller.close(); return; }
      controller.enqueue(new Uint8Array(1_000_000));
    },
  });
  const oversized = new Request("http://localhost/api/product-images", {
    method: "POST",
    headers: { "content-type": "multipart/form-data; boundary=fixture" },
    body: stream,
    duplex: "half",
  } as RequestInit & { duplex: "half" });

  const refused = await imageRoute.POST(oversized);
  assert.equal(refused.status, 413);
  assert.match(String((await refused.json() as { error?: string }).error), /2,5 Mo/);
  assert.ok(chunks <= 4, `lecture interrompue avant la fin du flux (${chunks} tranches de 1 Mo lues)`);
});

test("A4 — upload: une vraie photo passe, un faux type MIME est refuse, un profil non autorise recoit 403", async () => {
  const ownerId = await createUser("Proprietaire 7", "owner7@fixture.test");
  const sellerId = await createUser("Vendeuse", "vendeuse@fixture.test");
  await addMember(ownerId, sellerId, "seller", "active");

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAAABgQBAFk2ZQAAAABJRU5ErkJggg==",
    "base64",
  );

  actAs(await sessionFor(ownerId));
  const acceptedForm = new FormData();
  acceptedForm.append("photo", new Blob([png], { type: "image/png" }), "produit.png");
  const accepted = await imageRoute.POST(new Request("http://localhost/api/product-images", { method: "POST", body: acceptedForm }));
  assert.equal(accepted.status, 201);
  const stored = await accepted.json() as { imageUrl?: string };
  assert.match(String(stored.imageUrl), /^\/api\/product-images\/[0-9a-f-]{36}$/);

  // Meme fichier, mais declare PDF: les octets ne correspondent pas au type annonce.
  const lyingForm = new FormData();
  lyingForm.append("photo", new Blob([png], { type: "image/jpeg" }), "mensonge.jpg");
  const lying = await imageRoute.POST(new Request("http://localhost/api/product-images", { method: "POST", body: lyingForm }));
  assert.equal(lying.status, 415);

  actAs(await sessionFor(sellerId));
  const forbiddenForm = new FormData();
  forbiddenForm.append("photo", new Blob([png], { type: "image/png" }), "produit.png");
  const forbidden = await imageRoute.POST(new Request("http://localhost/api/product-images", { method: "POST", body: forbiddenForm }));
  assert.equal(forbidden.status, 403);

  actAs(null);
  const anonymous = await imageRoute.POST(new Request("http://localhost/api/product-images", { method: "POST", body: forbiddenForm }));
  assert.equal(anonymous.status, 401);
});

test("A2 — le compteur d'adresse n'est utilise que si une adresse reelle est fournie", async () => {
  const { clientAddressKey } = await import("../app/lib/local-auth.ts");
  const forwarded = (value: string) => new Request("http://localhost/api/auth/login", { headers: { "x-forwarded-for": value } });

  delete process.env.BAARA_TRUST_PROXY_IP;
  assert.equal(clientAddressKey(forwarded("203.0.113.9")), "untrusted-proxy", "sans preuve operateur, l'en-tete client est ignore");

  process.env.BAARA_TRUST_PROXY_IP = "true";
  try {
    assert.equal(clientAddressKey(forwarded("6.6.6.6, 198.51.100.4")), "198.51.100.4", "seul le dernier relais (pose par notre proxy) compte");
    assert.equal(clientAddressKey(forwarded("pas-une-ip")), "untrusted-proxy");
  } finally {
    delete process.env.BAARA_TRUST_PROXY_IP;
  }
});

test('A1 — suspension enforced on every shop route family, without changing original owner data', async () => {
  const owner = await createUser('Owner all', 'allowner@fixture.test');
  const member = await createUser('Member all', 'allmember@fixture.test');
  await addMember(owner, member, 'manager', 'suspended');
  actAs(await sessionFor(member));
  const request = () => jsonRequest('http://localhost/api/test', 'POST', {});
  const events = await import('../app/api/events/route.ts');
  const team = await import('../app/api/team/route.ts');
  const share = await import('../app/api/share/route.ts');
  const grants = await import('../app/api/access-grants/route.ts');
  const receipts = await import('../app/api/receipts/route.ts');
  const qr = await import('../app/api/qr/route.ts');
  const media = await import('../app/api/product-images/[id]/route.ts');
  const accessLink = await import('../app/api/team/access-link/route.ts');
  const billing = await import('../app/api/billing/checkout/route.ts');
  const checks = [() => events.GET(request()), () => events.POST(request()), () => team.GET(), () => team.POST(request()), () => team.PATCH(request()), () => share.GET(request()), () => share.POST(request()), () => share.DELETE(request()), () => grants.GET(), () => grants.POST(request()), () => receipts.POST(request()), () => qr.GET(), () => imageRoute.POST(request()), () => media.GET(request(), { params: Promise.resolve({ id: crypto.randomUUID() }) }), () => media.DELETE(request(), { params: Promise.resolve({ id: crypto.randomUUID() }) }), () => accessLink.POST(request()), () => billing.POST(request())];
  for (const check of checks) { const response = await check(); assert.ok(response); assert.equal(response.status, 403); }
});

test('A3 — concurrent same-version writers yield one success and one conflict; snapshot/catalog remain consistent', async () => {
  const owner = await createUser('Concurrent', 'concurrent@fixture.test');
  actAs(await sessionFor(owner));
  const initial = shopPayload('Initial concurrent');
  await seedSnapshot(owner, 'concurrent@fixture.test', initial, '2026-09-27T00:00:00.000Z');
  const payloadA = { ...initial, products: initial.products.map(p => ({ ...p, price: 1200 })), shop: { name: 'Writer A', currency: 'XOF' } };
  const payloadB = { ...initial, products: initial.products.map(p => ({ ...p, price: 1300 })), shop: { name: 'Writer B', currency: 'XOF' } };
  const responses = await Promise.all([payloadA, payloadB].map(payload => syncRoute.PUT(jsonRequest('http://localhost/api/sync', 'PUT', payload, { 'x-barafor-shop': owner, 'x-barafor-version': '2026-09-27T00:00:00.000Z' }))));
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const current = JSON.parse((await snapshotOf(owner))!.payload);
  const catalog = await env.DB.prepare('SELECT shop_name FROM product_qr_catalog WHERE owner_id = ? AND active = 1').bind(owner).first<{ shop_name: string }>();
  assert.equal(catalog?.shop_name, current.shop.name);
  const audit = await env.DB.prepare('SELECT actor_user_id FROM access_audit_events WHERE owner_id=? LIMIT 1').bind(owner).first<{ actor_user_id: string }>();
  assert.equal(audit?.actor_user_id, owner);
});

test('A2 — untrusted spoofed forwarding cannot block a correct login and expired windows restart', async () => {
  delete process.env.BAARA_TRUST_PROXY_IP;
  const email = 'untrusted@fixture.test'; await createUser('No trusted proxy', email);
  const request = (password: string, ip: string) => loginRoute.POST(jsonRequest('http://localhost/api/auth/login', 'POST', { email, password }, { 'x-forwarded-for': ip, 'cf-connecting-ip': ip }));
  for (let i = 0; i < 5; i++) assert.equal((await request('wrong', `1.1.1.${i}`)).status, 401);
  assert.equal((await request('wrong', '2.2.2.2')).status, 429);
  assert.equal((await request('motdepasse123', '3.3.3.3')).status, 200);
  const { recordRateFailures, isRateLimited } = await import('../app/lib/local-auth.ts');
  const buckets = [{ scope: 'expiry-test', identity: email, limit: 2 }];
  await recordRateFailures(buckets); await recordRateFailures(buckets); assert.equal(await isRateLimited(buckets), true);
  await env.DB.prepare("UPDATE auth_rate_limits SET window_started_at=datetime('now','-16 minutes')").run();
  assert.equal(await isRateLimited(buckets), false);
  await recordRateFailures(buckets); assert.equal(await isRateLimited(buckets), false);
});

test('A4 — concurrent photo quota cannot overshoot; delete frees capacity; other shop cannot read', async () => {
  const owner = await createUser('Quota', 'quota@fixture.test');
  const other = await createUser('Other quota', 'otherquota@fixture.test');
  actAs(await sessionFor(owner)); process.env.BAARA_SHOP_IMAGE_QUOTA_COUNT = '1';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAAABgQBAFk2ZQAAAABJRU5ErkJggg==', 'base64');
  const upload = () => { const body = new FormData(); body.append('photo', new Blob([png], { type: 'image/png' }), 'fixture.png'); return imageRoute.POST(new Request('http://localhost/api/product-images', { method: 'POST', body })); };
  try {
    const results = await Promise.all([upload(), upload()]);
    assert.deepEqual(results.map(r => r.status).sort(), [201, 413]);
    const id = ((await results.find(r => r.status === 201)!.json()) as { imageUrl: string }).imageUrl.split('/').pop()!;
    const media = await import('../app/api/product-images/[id]/route.ts');
    actAs(await sessionFor(other));
    assert.equal((await media.GET(new Request('http://localhost'), { params: Promise.resolve({ id }) })).status, 404);
    actAs(null); assert.equal((await media.GET(new Request('http://localhost'), { params: Promise.resolve({ id }) })).status, 401);
    actAs(await sessionFor(owner));
    assert.equal((await media.DELETE(new Request('http://localhost', { method: 'DELETE' }), { params: Promise.resolve({ id }) })).status, 200);
    assert.equal((await upload()).status, 201);
  } finally { delete process.env.BAARA_SHOP_IMAGE_QUOTA_COUNT; }
});

test('A4 — declared oversized content is rejected before reading any byte', async () => {
  const owner = await createUser('Declared', 'declared@fixture.test'); actAs(await sessionFor(owner));
  let reads = 0;
  const body = new ReadableStream({ pull(c) { reads++; c.enqueue(new Uint8Array(1)); } }, { highWaterMark: 0 });
  const response = await imageRoute.POST(new Request('http://localhost/api/product-images', { method: 'POST', body, duplex: 'half', headers: { 'content-length': '999999999', 'content-type': 'multipart/form-data; boundary=fixture' } } as RequestInit & { duplex: 'half' }));
  assert.equal(response.status, 413); assert.equal(reads, 0);
});

test('A5 — real login/register handlers reject malformed/cross-origin/invitation failures and revoke session on logout', async () => {
  const malformed = await loginRoute.POST(new Request('http://localhost/api/auth/login', { method: 'POST', body: '{' }));
  assert.equal(malformed.status, 400);
  const cross = await registerRoute.POST(jsonRequest('http://localhost/api/auth/register', 'POST', {}, { origin: 'https://attacker.invalid' }));
  assert.equal(cross.status, 403);
  process.env.BAARA_BETA_INVITES_REQUIRED = 'true';
  try {
    const refused = await registerRoute.POST(jsonRequest('http://localhost/api/auth/register', 'POST', { email: 'noinvite@fixture.test', name: 'No invite', password: 'fixture-password' }));
    assert.equal(refused.status, 403);
    assert.equal(await env.DB.prepare('SELECT id FROM local_users WHERE email=?').bind('noinvite@fixture.test').first(), null);
  } finally { delete process.env.BAARA_BETA_INVITES_REQUIRED; }
  const id = await createUser('Logout', 'logout@fixture.test'); actAs(await sessionFor(id));
  const logout = await import('../app/api/auth/logout/route.ts');
  assert.equal((await logout.POST(new Request('http://localhost/api/auth/logout', { method: 'POST' }))).status, 303);
  assert.equal((await syncRoute.GET()).status, 401);
});

test('A3/A4 — client conflict choices and restore checkpoints preserve both versions, isolate identities and fail closed when full', async () => {
  const { saveRestoreCheckpoint, loadRestoreCheckpoint } = await import('../app/lib/restore.ts');
  const { resolveConflict, saveConflictCopy, readConflictCopy, completeConflictCopy, pushSnapshot } = await import('../app/lib/sync.ts');
  const entries = new Map<string, string>();
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  const originalFetch = globalThis.fetch;
  const empty = { shop: null, products: [], expenses: [], sales: [], credits: [] };
  try {
    const local = { ...empty, credits: [{ id: 1, customer: 'Fixture', phone: '', amount: 10, paid: 0, due: '', reason: '' }] };
    const pending = { local, cloud: empty, cloudUpdatedAt: 'v2', savedAt: new Date().toISOString() };
    saveConflictCopy('account-a', pending);
    assert.deepEqual(readConflictCopy('account-a'), pending);
    assert.equal(readConflictCopy('account-b'), null);
    // Both choices keep what each side added; the choice only settles differing fields.
    assert.deepEqual(resolveConflict('local', pending), { state: local, version: 'v2', push: true });
    assert.deepEqual(resolveConflict('cloud', pending), { state: local, version: 'v2', push: true });
    completeConflictCopy('account-a'); assert.equal(readConflictCopy('account-a'), null);
    assert.match(entries.get('baara-conflict-copy:account-a')!, /Fixture/);
    saveRestoreCheckpoint('account-a', local, storage);
    assert.deepEqual(loadRestoreCheckpoint('account-a', storage), local);
    assert.equal(loadRestoreCheckpoint('account-b', storage), null);
    const full = { ...storage, setItem: () => { throw new Error('quota'); } };
    assert.throws(() => saveRestoreCheckpoint('account-a', empty, full), /quota/);
    assert.deepEqual(loadRestoreCheckpoint('account-a', storage), local);

    const owner = await createUser('Client helpers', 'clienthelpers@fixture.test'); actAs(await sessionFor(owner));
    await seedSnapshot(owner, 'clienthelpers@fixture.test', empty, 'server-v1');
    globalThis.fetch = async (_input, init) => syncRoute.PUT(new Request('http://localhost/api/sync', init));
    const outcome = await pushSnapshot(local, 'old-version', owner);
    assert.equal(outcome.status, 'conflict');
    if (outcome.status !== 'conflict') throw new Error('missing conflict');
    const chosen = resolveConflict('local', { local, cloud: outcome.cloud, cloudUpdatedAt: outcome.updatedAt });
    assert.equal((await pushSnapshot(chosen.state, chosen.version, owner)).status, 'synced');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('A1/A3 — same user changing shop A to B cannot load, restore, drain or push A data into B', async () => {
  const helpers = await import('../app/lib/sync.ts');
  const restore = await import('../app/lib/restore.ts');
  const ownerA = await createUser('Scope A', 'scope-a@fixture.test');
  const ownerB = await createUser('Scope B', 'scope-b@fixture.test');
  const email = 'shared-member@fixture.test';
  const member = await createUser('Shared member', email);
  await addMember(ownerA, member, 'seller', 'active');
  await seedSnapshot(ownerA, 'scope-a@fixture.test', shopPayload('Private A'), 'same-version');
  await seedSnapshot(ownerB, 'scope-b@fixture.test', shopPayload('Private B'), 'same-version');
  actAs(await sessionFor(member));
  const entries = new Map<string, string>();
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => entries.get(k) ?? null, setItem: (k: string, v: string) => { entries.set(k, v); } } });
  globalThis.fetch = async (_input, init) => init?.method === 'PUT' ? syncRoute.PUT(new Request('http://localhost/api/sync', init)) : syncRoute.GET();
  try {
    const first = await helpers.fetchSnapshot();
    assert.equal(first.user.shopId, ownerA);
    const keyA = helpers.localScopeKey(email, first.user.shopId);
    const unsyncedA = { ...first.snapshot!, credits: [{ id: 1, customer: 'Private A credit', phone: '', amount: 99, paid: 0, due: '', reason: '' }] };
    helpers.saveLocal(keyA, unsyncedA);
    helpers.saveConflictCopy(keyA, { local: unsyncedA, cloud: first.snapshot, cloudUpdatedAt: first.updatedAt, savedAt: new Date().toISOString() });
    helpers.acknowledgeLocal(keyA, first.snapshot!);
    restore.saveRestoreCheckpoint(keyA, unsyncedA);
    helpers.queueOfflineEvent(keyA, { eventType: 'sale', label: 'Private A event', amount: 99, metadata: {} });
    helpers.saveLocal(email, unsyncedA); // old email-only cache intentionally untrusted
    await env.DB.prepare('UPDATE shop_members SET status=? WHERE user_id=?').bind('suspended', member).run();
    await env.DB.prepare('UPDATE shop_members SET shop_owner_id=?, status=? WHERE user_id=?').bind(ownerB, 'active', member).run();
    const second = await helpers.fetchSnapshot();
    const keyB = helpers.localScopeKey(email, second.user.shopId);
    assert.equal(second.user.shopId, ownerB);
    assert.notEqual(keyA, keyB);
    assert.equal(helpers.loadLocal(keyB), null);
    assert.equal(helpers.readConflictCopy(keyB), null);
    assert.equal(restore.loadRestoreCheckpoint(keyB), null);
    assert.equal(await helpers.drainOfflineQueue(keyB), 0);
    assert.equal(helpers.hasUnsyncedLocal(keyB, unsyncedA, second.snapshot), true); // acknowledgement cannot cross shops
    assert.deepEqual(helpers.loadLocal(keyA), unsyncedA);
    assert.deepEqual(restore.loadRestoreCheckpoint(keyA), unsyncedA);
    assert.match(helpers.legacyArchive(email), /Private A credit/);
    assert.equal(JSON.parse(helpers.legacyArchive(email)).format, 'baara-legacy-unscoped-archive');
    const beforeB = await snapshotOf(ownerB);
    await assert.rejects(() => helpers.pushSnapshot(unsyncedA, second.updatedAt, ownerA), /boutique active/);
    assert.deepEqual(await snapshotOf(ownerB), beforeB);
    const stale = await syncRoute.PUT(jsonRequest('http://localhost/api/sync', 'PUT', unsyncedA, { 'x-barafor-shop': ownerA, 'x-barafor-version': second.updatedAt! }));
    assert.equal(stale.status, 412);
    const refusedPayload = await stale.json();
    assert.equal(refusedPayload.code, 'shop_scope_changed');
    assert.equal('snapshot' in refusedPayload, false);
    assert.doesNotMatch(JSON.stringify(refusedPayload), /Private B/);
    const missing = await syncRoute.PUT(jsonRequest('http://localhost/api/sync', 'PUT', unsyncedA, { 'x-barafor-version': second.updatedAt! }));
    assert.equal(missing.status, 412);
    for (const modulePath of ['../app/api/events/route.ts', '../app/api/receipts/route.ts']) {
      const route = await import(modulePath);
      const response = await route.POST(jsonRequest('http://localhost', 'POST', {}, { 'x-barafor-shop': ownerA }));
      assert.equal(response.status, 412);
    }
    // Suspension then independent personal shop produces a third distinct scope.
    await env.DB.prepare('UPDATE shop_members SET status=? WHERE user_id=?').bind('suspended', member).run();
    assert.equal((await syncRoute.GET()).status, 403);
    assert.equal((await shopCreateRoute.POST(new Request('http://localhost', { method: 'POST' }))).status, 201);
    const personal = await helpers.fetchSnapshot();
    assert.equal(personal.user.shopId, member);
    const personalKey = helpers.localScopeKey(email, personal.user.shopId);
    assert.equal(helpers.loadLocal(personalKey), null);
    assert.equal(helpers.readConflictCopy(personalKey), null);
    assert.equal(restore.loadRestoreCheckpoint(personalKey), null);
    assert.deepEqual(await snapshotOf(ownerB), beforeB);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('A3 — sync body cap rejects declared and streamed oversized JSON before parse', async () => {
  const owner = await createUser('Bounded sync', 'bounded-sync@fixture.test'); actAs(await sessionFor(owner));
  let reads = 0;
  const declared = new ReadableStream({ pull(c) { reads++; c.enqueue(new Uint8Array(1)); } }, { highWaterMark: 0 });
  const response = await syncRoute.PUT(new Request('http://localhost/api/sync', { method: 'PUT', body: declared, duplex: 'half', headers: { 'x-barafor-shop': owner, 'content-length': '750001' } } as RequestInit & { duplex: 'half' }));
  assert.equal(response.status, 413); assert.equal(reads, 0);
  const streamed = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(750001)); c.close(); } });
  const streamedResponse = await syncRoute.PUT(new Request('http://localhost/api/sync', { method: 'PUT', body: streamed, duplex: 'half', headers: { 'x-barafor-shop': owner } } as RequestInit & { duplex: 'half' }));
  assert.equal(streamedResponse.status, 413);
  assert.equal(await snapshotOf(owner), null);
});

test('proxy — configured public origin authenticates through internal Next URL and refuses forged origins', async () => {
  const { isSameOrigin } = await import('../app/lib/local-auth.ts');
  const previousOrigin = process.env.BAARA_PUBLIC_ORIGIN;
  const previousNodeEnv = process.env.NODE_ENV;
  const runtimeEnv = process.env as Record<string, string | undefined>;
  try {
    runtimeEnv.NODE_ENV = 'production';
    process.env.BAARA_PUBLIC_ORIGIN = 'https://BARAFORT.awema.cloud:443/';
    const request = (origin?: string, additional: Record<string, string> = {}) => jsonRequest('http://localhost:3000/api/auth/login', 'POST', { email: 'nonexistent-proxy@fixture.test', password: 'wrong-password' }, { ...(origin === undefined ? {} : { origin }), ...additional });
    assert.equal((await loginRoute.POST(request('https://barafort.awema.cloud'))).status, 401);
    for (const origin of ['https://barafort.awema.cloud.evil.invalid', 'https://barafort.awema.cloud@evil.invalid', 'http://barafort.awema.cloud', 'https://barafort.awema.cloud:444', 'null', '', 'invalid', 'https://barafort.awema.cloud/path', 'https://barafort.awema.cloud, https://evil.invalid']) {
      assert.equal((await loginRoute.POST(request(origin, { 'x-forwarded-host': 'barafort.awema.cloud', 'x-forwarded-proto': 'https', host: 'barafort.awema.cloud' }))).status, 403, origin);
    }
    assert.equal(isSameOrigin(request(undefined)), true); // explicit non-browser API behavior
    process.env.BAARA_PUBLIC_ORIGIN = 'invalid';
    assert.equal(isSameOrigin(request('https://barafort.awema.cloud')), false);
    assert.equal(isSameOrigin(request(undefined)), false);
    delete process.env.BAARA_PUBLIC_ORIGIN;
    assert.equal(isSameOrigin(request('http://localhost:3000')), false);
    runtimeEnv.NODE_ENV = 'test';
    assert.equal(isSameOrigin(request('http://localhost:3000')), true);
    assert.equal(isSameOrigin(request('https://evil.invalid', { 'x-forwarded-host': 'evil.invalid' })), false);
  } finally {
    if (previousOrigin === undefined) delete process.env.BAARA_PUBLIC_ORIGIN; else process.env.BAARA_PUBLIC_ORIGIN = previousOrigin;
    if (previousNodeEnv === undefined) delete runtimeEnv.NODE_ENV; else runtimeEnv.NODE_ENV = previousNodeEnv;
  }
});

test("historique des ventes — la copie garde un mois, le reste part dans l'historique, sans double baisse de stock", async () => {
  const ownerId = await createUser("Proprietaire historique", "owner-history@fixture.test");
  const cashierId = await createUser("Caissier historique", "cashier-history@fixture.test");
  await addMember(ownerId, cashierId, "cashier", "active");
  const version = "2026-09-27T06:00:00.000Z";
  const base = { ...shopPayload("Boutique historique"), products: [{ ...shopPayload("x").products[0], stock: 50 }] };
  await seedSnapshot(ownerId, "owner-history@fixture.test", base, version);
  actAs(await sessionFor(ownerId));

  const old = { id: "BA-VIEILLE", qrToken: crypto.randomUUID(), total: 1000, method: "Espèces", date: "", createdAt: new Date(Date.now() - 45 * 86_400_000).toISOString(), items: [{ productId: 1, name: "Riz", qty: 1, price: 1000, cost: 700 }] };
  const today = { ...old, id: "BA-DU-JOUR", qrToken: crypto.randomUUID(), createdAt: new Date().toISOString() };
  const pushed = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, products: [{ ...base.products[0], stock: 48 }], sales: [today, old] }, { "x-barafor-shop": ownerId, "x-barafor-version": version }));
  assert.equal(pushed.status, 200);
  const v2 = String((await pushed.json() as { updatedAt?: string }).updatedAt);
  const stored = JSON.parse(String((await snapshotOf(ownerId))?.payload)) as { sales: Array<{ id: string }>; products: Array<{ stock: number }> };
  assert.deepEqual(stored.sales.map((row) => row.id), ["BA-DU-JOUR"], "la vente de 45 jours quitte la copie");
  const history = await env.DB.prepare("SELECT sale_id FROM shop_sales WHERE owner_id = ? ORDER BY created_at DESC").bind(ownerId).all<{ sale_id: string }>();
  assert.deepEqual(history.results.map((row) => row.sale_id), ["BA-DU-JOUR", "BA-VIEILLE"]);

  // A cashier's phone still holding the old sale sends it again: not a new sale.
  actAs(await sessionFor(cashierId));
  const stale = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, products: [{ ...base.products[0], stock: 48 }], sales: [today, old] }, { "x-barafor-shop": ownerId, "x-barafor-version": v2 }));
  assert.equal(stale.status, 200);
  const after = JSON.parse(String((await snapshotOf(ownerId))?.payload)) as { sales: Array<{ id: string }>; products: Array<{ stock: number }> };
  assert.equal(after.products[0].stock, 48, "le stock n'est pas retiré une seconde fois");
  assert.deepEqual(after.sales.map((row) => row.id), ["BA-DU-JOUR"]);

  // History pages: newest first, costs hidden from the cashier, cursor reaches the old sale.
  const first = await salesRoute.GET(new Request("http://localhost/api/sales"));
  assert.equal(first.status, 200);
  const page = await first.json() as { sales: Array<{ id: string; items: Array<{ cost?: number }> }>; next: unknown };
  assert.deepEqual(page.sales.map((row) => row.id), ["BA-DU-JOUR", "BA-VIEILLE"]);
  assert.equal(page.sales[1].items[0].cost, undefined);
  assert.equal(page.next, null);
  const older = await salesRoute.GET(new Request(`http://localhost/api/sales?before=${encodeURIComponent(today.createdAt)}&id=BA-DU-JOUR`));
  assert.deepEqual((await older.json() as { sales: Array<{ id: string }> }).sales.map((row) => row.id), ["BA-VIEILLE"]);

  // The owner cancels the old sale from an old copy: the history records it, never undone.
  actAs(await sessionFor(ownerId));
  const v3 = String((await snapshotOf(ownerId))?.updated_at);
  const cancel = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, sales: [today, { ...old, cancelled: true }] }, { "x-barafor-shop": ownerId, "x-barafor-version": v3 }));
  assert.equal(cancel.status, 200);
  const cancelled = await env.DB.prepare("SELECT cancelled, json_extract(payload, '$.cancelled') AS flag FROM shop_sales WHERE owner_id = ? AND sale_id = 'BA-VIEILLE'").bind(ownerId).first<{ cancelled: number; flag: number }>();
  assert.deepEqual({ ...cancelled }, { cancelled: 1, flag: 1 });
});

test("historique des ventes — la migration reprend les ventes déjà présentes dans les copies", async () => {
  const ownerId = await createUser("Proprietaire reprise", "owner-backfill@fixture.test");
  const sales = [{ id: "BA-R1", total: 1, method: "Espèces", createdAt: "2026-01-02T10:00:00.000Z", cancelled: true, items: [] }, { id: "BA-R2", total: 2, method: "Espèces", items: [] }];
  await seedSnapshot(ownerId, "owner-backfill@fixture.test", { ...shopPayload("Boutique reprise"), sales }, "2026-09-27T07:00:00.000Z");
  const { readFile } = await import("node:fs/promises");
  const migration = await readFile(resolve("drizzle/0020_shop_sales.sql"), "utf8");
  const backfill = migration.split("--> statement-breakpoint").pop() as string;
  await env.DB.prepare(backfill.trim().replace(/;$/, "")).run();
  const rows = await env.DB.prepare("SELECT sale_id, created_at, cancelled FROM shop_sales WHERE owner_id = ? ORDER BY sale_id").bind(ownerId).all<{ sale_id: string; created_at: string; cancelled: number }>();
  assert.deepEqual(rows.results.map((row) => ({ ...row })), [
    { sale_id: "BA-R1", created_at: "2026-01-02T10:00:00.000Z", cancelled: 1 },
    { sale_id: "BA-R2", created_at: "2026-09-27T07:00:00.000Z", cancelled: 0 },
  ]);
});

test("reçus — une vente synchronisée ne peut ni réécrire ni réactiver un reçu public existant", async () => {
  const ownerId = await createUser("Proprietaire recu", "owner-receipt@fixture.test");
  const sellerId = await createUser("Vendeur recu", "seller-receipt@fixture.test");
  await addMember(ownerId, sellerId, "seller", "active");
  const base = { ...shopPayload("Boutique recu"), products: [{ ...shopPayload("x").products[0], stock: 50 }] };
  await seedSnapshot(ownerId, "owner-receipt@fixture.test", base, "2026-09-27T08:00:00.000Z");
  actAs(await sessionFor(ownerId));
  const token = crypto.randomUUID();
  const original = { id: "BA-ORIGINAL", qrToken: token, total: 1000, method: "Espèces", date: "", createdAt: new Date().toISOString(), items: [{ productId: 1, name: "Riz", qty: 1, price: 1000 }] };
  const first = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, sales: [original] }, { "x-barafor-shop": ownerId, "x-barafor-version": "2026-09-27T08:00:00.000Z" }));
  assert.equal(first.status, 200);
  const v2 = (await first.json() as { updatedAt: string }).updatedAt;
  const cancel = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, sales: [{ ...original, cancelled: true }] }, { "x-barafor-shop": ownerId, "x-barafor-version": v2 }));
  assert.equal(cancel.status, 200);
  const v3 = (await cancel.json() as { updatedAt: string }).updatedAt;

  // The seller reuses the printed QR token in a "new" sale with another total.
  actAs(await sessionFor(sellerId));
  const forged = { ...original, id: "BA-FORGED", total: 99000, items: [{ productId: 1, name: "Riz", qty: 1, price: 99000 }] };
  const attempt = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, sales: [forged, { ...original, cancelled: true }] }, { "x-barafor-shop": ownerId, "x-barafor-version": v3 }));
  assert.equal(attempt.status, 200);
  const receipt = await env.DB.prepare("SELECT receipt_id, total, cancelled FROM receipt_qr_catalog WHERE qr_token = ?").bind(token).first<{ receipt_id: string; total: number; cancelled: number }>();
  assert.deepEqual({ ...receipt }, { receipt_id: "BA-ORIGINAL", total: 1000, cancelled: 1 });

  // The owner sends back an old copy where the sale is still active: it stays cancelled.
  actAs(await sessionFor(ownerId));
  const v4 = String((await snapshotOf(ownerId))?.updated_at);
  const revive = await syncRoute.PUT(jsonRequest("http://localhost/api/sync", "PUT", { ...base, sales: [original] }, { "x-barafor-shop": ownerId, "x-barafor-version": v4 }));
  assert.equal(revive.status, 200);
  const stored = JSON.parse(String((await snapshotOf(ownerId))?.payload)) as { sales: Array<{ id: string; cancelled?: boolean }> };
  assert.equal(stored.sales.find((row) => row.id === "BA-ORIGINAL")?.cancelled, true);
  assert.equal((await env.DB.prepare("SELECT cancelled FROM receipt_qr_catalog WHERE qr_token = ?").bind(token).first<{ cancelled: number }>())?.cancelled, 1);
});
