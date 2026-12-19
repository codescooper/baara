// Assistant du commerçant (MCP) : connexion OAuth, outils de lecture et d'écriture, droits
// par profil, isolation entre boutiques, coupure d'une connexion.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { register } from "node:module";

import { migrate } from "../server/sqlite.ts";
import { hashPassword, hashSessionToken, randomHex } from "../app/lib/auth-crypto.ts";

register("./helpers/next-resolve.mjs", import.meta.url);
const dataDir = await mkdtemp(join(tmpdir(), "barafort-assistant-"));
process.env.BAARA_DATA_DIR = dataDir;
const { env } = await import("../server/runtime.ts");
const oauth = await import("../app/lib/assistant/oauth.ts");
const registerRoute = await import("../app/api/oauth/register/route.ts");
const authorizeRoute = await import("../app/api/oauth/authorize/route.ts");
const tokenRoute = await import("../app/api/oauth/token/route.ts");
const mcpRoute = await import("../app/api/mcp/route.ts");
const connectionsRoute = await import("../app/api/assistant-connections/route.ts");
const resourceMetadata = await import("../app/.well-known/oauth-protected-resource/[[...path]]/route.ts");
const serverMetadata = await import("../app/.well-known/oauth-authorization-server/[[...path]]/route.ts");
migrate(env.DB, resolve("drizzle"));
test.after(async () => { env.DB.close(); await rm(dataDir, { recursive: true, force: true }); });

const ORIGIN = "http://localhost";
const REDIRECT = "https://assistant.example/callback";
const jar = ((globalThis as typeof globalThis & { __baaraTestCookies?: Record<string, string> }).__baaraTestCookies ||= {}) as Record<string, string>;

async function account(name: string, email: string) {
  const id = crypto.randomUUID();
  const salt = randomHex(16);
  await env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, name, email, await hashPassword("motdepasse123", salt), salt).run();
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(await hashSessionToken(token), id, new Date(Date.now() + 86_400_000).toISOString()).run();
  return { id, email, token };
}
const riz = { id: 1, name: "Riz parfumé", emoji: "", price: 500, cost: 400, stock: 10, min: 2, unit: "kg", qrId: crypto.randomUUID() };
const savon = { id: 2, name: "Savon", emoji: "", price: 300, cost: 200, stock: 5, min: 1, unit: "pièce", qrId: crypto.randomUUID() };
async function shopFor(ownerId: string, email: string, name = "Boutique Test") {
  await env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)")
    .bind(ownerId, email, JSON.stringify({ shop: { name, country: "Côte d’Ivoire", currency: "FCFA", language: "fr", activity: "Commerce" }, products: [riz, savon], sales: [], expenses: [], credits: [] }), new Date().toISOString()).run();
}
const copyOf = async (ownerId: string) => JSON.parse((await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(ownerId).first<{ payload: string }>())!.payload);

const verifier = () => randomHex(32);
/** The whole connection as an assistant lives it: register, consent, code, tokens. */
async function connect(person: { id: string; token: string }, shopId: string, access: "read" | "write", clientName = "Claude") {
  const registered = await registerRoute.POST(new Request(`${ORIGIN}/api/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: clientName, redirect_uris: [REDIRECT] }) }));
  assert.equal(registered.status, 201);
  const { client_id: clientId } = await registered.json() as { client_id: string };
  const codeVerifier = verifier();
  const query = new URLSearchParams({ client_id: clientId, redirect_uri: REDIRECT, response_type: "code", code_challenge: await oauth.pkceChallenge(codeVerifier), code_challenge_method: "S256", state: "xyz", resource: `${ORIGIN}/api/mcp` }).toString();
  jar["baara-session"] = person.token;
  const approved = await authorizeRoute.POST(new Request(`${ORIGIN}/api/oauth/authorize`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ query, shopId, access, decision: "allow" }) }));
  delete jar["baara-session"];
  const answer = await approved.json() as { redirect?: string; error?: string };
  assert.equal(approved.status, 200, answer.error);
  const back = new URL(answer.redirect!);
  assert.equal(back.origin + back.pathname, REDIRECT);
  assert.equal(back.searchParams.get("state"), "xyz");
  const code = back.searchParams.get("code")!;
  const exchange = () => tokenRoute.POST(new Request(`${ORIGIN}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: codeVerifier, resource: `${ORIGIN}/api/mcp` }).toString() }));
  const issued = await exchange();
  assert.equal(issued.status, 200);
  const tokens = await issued.json() as { access_token: string; refresh_token: string; scope: string; expires_in: number };
  return { clientId, code, codeVerifier, exchange, ...tokens };
}

let nextId = 1;
const rpc = (accessToken: string | null, method: string, params: unknown = {}, headers: Record<string, string> = {}) =>
  mcpRoute.POST(new Request(`${ORIGIN}/api/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}), ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }) }));
async function call<T = Record<string, unknown>>(accessToken: string, name: string, args: unknown = {}) {
  const response = await rpc(accessToken, "tools/call", { name, arguments: args });
  assert.equal(response.status, 200);
  const payload = await response.json() as { result: { isError: boolean; structuredContent?: T; content: Array<{ text: string }> } };
  return { failed: payload.result.isError, data: payload.result.structuredContent as T, text: payload.result.content[0].text };
}

test("découverte : l'assistant apprend où s'enregistrer et où demander l'accord", async () => {
  const anonymous = await rpc(null, "initialize", { protocolVersion: "2025-11-25" });
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("www-authenticate") || "", /^Bearer resource_metadata="http:\/\/localhost\/\.well-known\/oauth-protected-resource\/api\/mcp", scope="boutique\.lecture boutique\.ecriture"$/);
  const resource = await (await resourceMetadata.GET(new Request(`${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`))).json() as { resource: string; authorization_servers: string[] };
  assert.equal(resource.resource, `${ORIGIN}/api/mcp`);
  assert.deepEqual(resource.authorization_servers, [ORIGIN]);
  const server = await (await serverMetadata.GET(new Request(`${ORIGIN}/.well-known/oauth-authorization-server`))).json() as Record<string, unknown>;
  assert.equal(server.issuer, ORIGIN);
  assert.equal(server.authorization_endpoint, `${ORIGIN}/assistant/autoriser`);
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);
  assert.equal(server.registration_endpoint, `${ORIGIN}/api/oauth/register`);
  assert.equal((await mcpRoute.GET()).status, 405);
});

test("enregistrement : seules des adresses de retour sûres sont acceptées", async () => {
  for (const uri of ["http://evil.example/cb", "javascript:alert(1)", "https://ok.example/cb#frag", "https://user:pass@ok.example/cb"]) {
    const refused = await registerRoute.POST(new Request(`${ORIGIN}/api/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "X", redirect_uris: [uri] }) }));
    assert.equal(refused.status, 400, uri);
  }
  const local = await registerRoute.POST(new Request(`${ORIGIN}/api/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "<b>Bureau</b>", redirect_uris: ["http://127.0.0.1:8765/callback"] }) }));
  assert.equal(local.status, 201);
  assert.equal((await local.json() as { client_name: string }).client_name, "bBureau/b");
});

test("accord : session obligatoire, adresse de retour exacte, boutique accessible, code à usage unique, PKCE", async () => {
  const owner = await account("Awa", "awa@fixture.test");
  await shopFor(owner.id, owner.email);
  const stranger = await account("Inconnu", "inconnu@fixture.test");
  const registered = await (await registerRoute.POST(new Request(`${ORIGIN}/api/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }) }))).json() as { client_id: string };
  const codeVerifier = verifier();
  const base = { client_id: registered.client_id, redirect_uri: REDIRECT, response_type: "code", code_challenge: await oauth.pkceChallenge(codeVerifier), code_challenge_method: "S256" };
  const approve = (query: Record<string, string>, body: Record<string, unknown>, headers: Record<string, string> = { origin: ORIGIN }) =>
    authorizeRoute.POST(new Request(`${ORIGIN}/api/oauth/authorize`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ query: new URLSearchParams(query).toString(), decision: "allow", access: "write", ...body }) }));

  assert.equal((await approve(base, { shopId: owner.id })).status, 401, "sans session");
  jar["baara-session"] = owner.token;
  assert.equal((await approve(base, { shopId: owner.id }, { origin: "https://evil.example" })).status, 403, "autre site");
  assert.equal((await approve(base, { shopId: owner.id }, {})).status, 403, "sans origine : pas un navigateur sur BARAFOR");
  assert.equal((await approve({ ...base, redirect_uri: "https://assistant.example/autre" }, { shopId: owner.id })).status, 400, "adresse de retour différente");
  assert.equal((await approve({ ...base, code_challenge_method: "plain" }, { shopId: owner.id })).status, 400, "PKCE plain refusé");
  assert.equal((await approve({ ...base, resource: "https://autre.example/mcp" }, { shopId: owner.id })).status, 400, "autre ressource");
  assert.equal((await approve(base, { shopId: stranger.id })).status, 400, "boutique d'un autre compte");
  const denied = await (await approve(base, { shopId: owner.id, decision: "deny" })).json() as { redirect: string };
  assert.equal(new URL(denied.redirect).searchParams.get("error"), "access_denied");
  assert.equal(new URL(denied.redirect).searchParams.get("code"), null);

  const ok = await (await approve(base, { shopId: owner.id })).json() as { redirect: string };
  delete jar["baara-session"];
  const code = new URL(ok.redirect).searchParams.get("code")!;
  const exchange = (over: Record<string, string>) => tokenRoute.POST(new Request(`${ORIGIN}/api/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: registered.client_id, redirect_uri: REDIRECT, code_verifier: codeVerifier, ...over }).toString() }));
  const wrongVerifier = await exchange({ code_verifier: verifier() });
  assert.equal(wrongVerifier.status, 400);
  // Un essai raté brûle le code : il ne peut pas être rejoué avec le bon secret.
  assert.equal((await exchange({})).status, 400);
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM assistant_connections WHERE user_id = ?").bind(owner.id).first("n"), 0);
});

test("lecture : résumé, produits, et rien sans l'accord « écriture »", async () => {
  const owner = await account("Koffi", "koffi@fixture.test");
  await shopFor(owner.id, owner.email, "Chez Koffi");
  const reader = await connect(owner, owner.id, "read");
  assert.equal(reader.scope, "boutique.lecture");
  const init = await (await rpc(reader.access_token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } })).json() as { result: { protocolVersion: string; capabilities: { tools: unknown } } };
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.ok(init.result.capabilities.tools);
  assert.equal((await rpc(reader.access_token, "initialize", { protocolVersion: "1999-01-01" }).then((r) => r.json()) as { result: { protocolVersion: string } }).result.protocolVersion, "2025-11-25");
  assert.equal((await rpc(reader.access_token, "tools/list", {}, { "mcp-protocol-version": "1999-01-01" })).status, 400);
  assert.equal((await rpc(reader.access_token, "tools/list", {}, { origin: "https://evil.example" })).status, 403);
  const notification = await mcpRoute.POST(new Request(`${ORIGIN}/api/mcp`, { method: "POST", headers: { authorization: `Bearer ${reader.access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }));
  assert.equal(notification.status, 202);

  const listed = await (await rpc(reader.access_token, "tools/list")).json() as { result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> } };
  assert.deepEqual(listed.result.tools.map((tool) => tool.name), ["boutique_info", "resume_du_jour", "lister_produits", "ventes_recentes", "lister_credits", "lister_depenses"]);
  assert.ok(listed.result.tools.every((tool) => tool.annotations.readOnlyHint));

  const info = await call<{ boutique: string; acces_assistant: string; profil: string }>(reader.access_token, "boutique_info");
  assert.deepEqual([info.data.boutique, info.data.acces_assistant, info.data.profil], ["Chez Koffi", "lecture seule", "Propriétaire"]);
  const low = await call<{ produits: Array<{ nom: string; prix_achat?: number }> }>(reader.access_token, "lister_produits", { recherche: "RIZ" });
  assert.deepEqual(low.data.produits.map((p) => [p.nom, p.prix_achat]), [["Riz parfumé", 400]]);
  const sale = await call(reader.access_token, "enregistrer_vente", { articles: [{ produit_id: 1, quantite: 1 }], mode_paiement: "Espèces" });
  assert.ok(sale.failed);
  assert.match(sale.text, /lecture seule/);
  assert.equal((await copyOf(owner.id)).sales.length, 0);
  const unknown = await (await rpc(reader.access_token, "tools/call", { name: "supprimer_tout" })).json() as { error: { code: number } };
  assert.equal(unknown.error.code, -32602);
});

test("écriture : vente, vente à crédit, versement, dépense, stock, produit — par le même chemin que les téléphones", async () => {
  const owner = await account("Mariam", "mariam@fixture.test");
  await shopFor(owner.id, owner.email);
  const writer = await connect(owner, owner.id, "write", "ChatGPT");
  assert.equal(writer.scope, "boutique.lecture boutique.ecriture");
  const tools = await (await rpc(writer.access_token, "tools/list")).json() as { result: { tools: unknown[] } };
  assert.equal(tools.result.tools.length, 12);

  const sale = await call<{ vente: string; total: number; recu: string; stock_restant: Array<{ stock: number }> }>(writer.access_token, "enregistrer_vente", { articles: [{ produit_id: 1, quantite: 1.5 }, { produit_id: 2, quantite: 2, prix_unitaire: 250 }], mode_paiement: "Espèces" });
  assert.ok(!sale.failed, sale.text);
  assert.equal(sale.data.total, 750 + 500);
  assert.deepEqual(sale.data.stock_restant.map((row) => row.stock), [8.5, 3]);
  let copy = await copyOf(owner.id);
  assert.equal(copy.sales[0].id, sale.data.vente);
  assert.equal(copy.sales[0].items[0].cost, 400, "le coût d'achat suit la vente, comme en caisse");
  // Reçu public et historique des ventes : écrits par la synchronisation elle-même.
  assert.equal(await env.DB.prepare("SELECT total FROM receipt_qr_catalog WHERE owner_id = ? AND receipt_id = ?").bind(owner.id, sale.data.vente).first("total"), 1250);
  assert.ok(sale.data.recu.endsWith(copy.sales[0].qrToken));
  const journal = await env.DB.prepare("SELECT label, amount, metadata FROM transaction_events WHERE owner_id = ? AND event_type = 'sale'").bind(owner.id).first<{ label: string; amount: number; metadata: string }>();
  assert.equal(journal!.label, `Vente ${sale.data.vente}`);
  assert.equal(journal!.amount, 1250);
  assert.equal(JSON.parse(journal!.metadata).assistant, "ChatGPT");

  const tooMuch = await call(writer.access_token, "enregistrer_vente", { articles: [{ produit_id: 2, quantite: 4 }], mode_paiement: "Espèces" });
  assert.match(tooMuch.text, /Stock insuffisant pour Savon : 3/);
  const fraction = await call(writer.access_token, "enregistrer_vente", { articles: [{ produit_id: 2, quantite: 0.5 }], mode_paiement: "Espèces" });
  assert.match(fraction.text, /nombre entier/);
  assert.equal((await copyOf(owner.id)).sales.length, 1);

  const onCredit = await call<{ total: number; credit: { id: number } }>(writer.access_token, "enregistrer_vente", { articles: [{ produit_id: 2, quantite: 1 }], mode_paiement: "Crédit", client_credit: { nom: "Fatou" } });
  assert.ok(!onCredit.failed, onCredit.text);
  const credits = await call<{ total_restant_du: number; credits: Array<{ id: number; client: string; reste: number }> }>(writer.access_token, "lister_credits");
  assert.deepEqual(credits.data.credits.map((c) => [c.client, c.reste]), [["Fatou", 300]]);
  assert.match((await call(writer.access_token, "enregistrer_versement", { credit_id: onCredit.data.credit.id, montant: 301 })).text, /ne doit plus que 300/);
  const paid = await call<{ reste: number }>(writer.access_token, "enregistrer_versement", { credit_id: onCredit.data.credit.id, montant: 100 });
  assert.equal(paid.data.reste, 200);
  assert.equal((await copyOf(owner.id)).credits[0].payments.length, 1);

  const expense = await call<{ montant: number }>(writer.access_token, "enregistrer_depense", { libelle: "Taxi livraison", montant: 1500, categorie: "Transport" });
  assert.equal(expense.data.montant, 1500);
  const day = await call<{ nombre_de_ventes: number; total_des_ventes: number; total_des_depenses: number; versements_de_credits_recus: number; resultat_estime: number }>(writer.access_token, "resume_du_jour");
  assert.deepEqual([day.data.nombre_de_ventes, day.data.total_des_ventes, day.data.total_des_depenses, day.data.versements_de_credits_recus], [2, 1550, 1500, 100]);
  assert.equal(day.data.resultat_estime, 1550 - (600 + 400 + 200) - 1500);

  assert.match((await call(writer.access_token, "ajuster_stock", { produit_id: 1, variation: 5, motif: "ok" })).text, /motif/);
  const adjusted = await call<{ stock_avant: number; stock_apres: number }>(writer.access_token, "ajuster_stock", { produit_id: 1, variation: 20, motif: "Livraison du grossiste" });
  assert.deepEqual([adjusted.data.stock_avant, adjusted.data.stock_apres], [8.5, 28.5]);
  const audit = await env.DB.prepare("SELECT reason FROM access_audit_events WHERE owner_id = ? AND action = 'stock_adjusted' ORDER BY created_at DESC LIMIT 1").bind(owner.id).first<{ reason: string }>();
  assert.match(audit!.reason, /via l’assistant ChatGPT : Livraison du grossiste/);

  const created = await call<{ id: number; nom: string }>(writer.access_token, "creer_produit", { nom: "Sucre", prix_vente: 700, prix_achat: 550, stock: 12, unite: "kg" });
  assert.ok(!created.failed, created.text);
  assert.match((await call(writer.access_token, "creer_produit", { nom: "  sucre ", prix_vente: 700 })).text, /existe déjà/);
  const edited = await call<{ apres: { prix_vente: number } }>(writer.access_token, "modifier_produit", { produit_id: created.data.id, prix_vente: 750 });
  assert.equal(edited.data.apres.prix_vente, 750);
  copy = await copyOf(owner.id);
  const sucre = copy.products.find((product: { name: string }) => product.name === "Sucre");
  assert.deepEqual([sucre.price, sucre.cost, sucre.stock, typeof sucre.qrId], [750, 550, 12, "string"]);
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM product_qr_catalog WHERE owner_id = ? AND qr_id = ? AND active = 1").bind(owner.id, sucre.qrId).first("n"), 1);
  const history = await call<{ ventes: Array<{ id: string }> }>(writer.access_token, "ventes_recentes");
  assert.equal(history.data.ventes.length, 2);
});

test("droits : l'assistant d'un vendeur n'a que les droits du vendeur, et seulement dans sa boutique", async () => {
  const owner = await account("Patron", "patron@fixture.test");
  await shopFor(owner.id, owner.email);
  const seller = await account("Vendeur", "vendeur@fixture.test");
  const memberId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, permissions_json, created_by, created_at, updated_at) VALUES(?, ?, ?, 'seller', 'active', '{}', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(memberId, owner.id, seller.id, owner.id).run();
  const other = await account("Voisin", "voisin@fixture.test");
  await shopFor(other.id, other.email, "Boutique voisine");

  const assistant = await connect(seller, owner.id, "write");
  const products = await call<{ produits: Array<{ prix_achat?: number }> }>(assistant.access_token, "lister_produits");
  assert.ok(products.data.produits.every((product) => product.prix_achat === undefined), "pas de prix d'achat pour un vendeur");
  assert.ok((await call(assistant.access_token, "resume_du_jour")).failed);
  assert.ok((await call(assistant.access_token, "lister_credits")).failed);
  assert.match((await call(assistant.access_token, "ajuster_stock", { produit_id: 1, nouvelle_quantite: 99, motif: "Inventaire complet" })).text, /ne permet pas/);
  assert.match((await call(assistant.access_token, "enregistrer_depense", { libelle: "Faux frais", montant: 5000 })).text, /ne permet pas/);
  assert.match((await call(assistant.access_token, "enregistrer_vente", { articles: [{ produit_id: 1, quantite: 1 }], mode_paiement: "Crédit", client_credit: { nom: "Ami" } })).text, /crédit/);
  const sale = await call<{ total: number }>(assistant.access_token, "enregistrer_vente", { articles: [{ produit_id: 1, quantite: 2 }], mode_paiement: "Mobile money" });
  assert.ok(!sale.failed, sale.text);
  const copy = await copyOf(owner.id);
  assert.equal(copy.products[0].stock, 8);
  assert.equal(copy.products[0].cost, 400, "le coût d'achat du propriétaire est conservé");
  assert.equal(copy.sales[0].items[0].cost, 400, "le serveur remet le vrai coût dans la vente");
  assert.equal((await copyOf(other.id)).sales.length, 0, "la boutique voisine n'est jamais touchée");

  // Le propriétaire voit cette connexion et peut la couper ; le voisin ne voit rien.
  jar["baara-session"] = other.token;
  assert.equal((await (await connectionsRoute.GET()).json() as { connections: unknown[] }).connections.length, 0);
  jar["baara-session"] = owner.token;
  const seen = await (await connectionsRoute.GET()).json() as { connections: Array<{ id: string; mine: boolean; accountName: string }> };
  assert.deepEqual(seen.connections.map((c) => [c.mine, c.accountName]), [[false, "Vendeur"]]);
  delete jar["baara-session"];

  // Suspendu par le propriétaire : l'assistant perd l'accès aussitôt, sans attendre le jeton.
  await env.DB.prepare("UPDATE shop_members SET status = 'suspended' WHERE id = ?").bind(memberId).run();
  const afterSuspension = await call(assistant.access_token, "lister_produits");
  assert.ok(afterSuspension.failed);
  assert.match(afterSuspension.text, /suspendu|plus accès/);
  await env.DB.prepare("UPDATE shop_members SET status = 'active' WHERE id = ?").bind(memberId).run();
  assert.ok(!(await call(assistant.access_token, "lister_produits")).failed);

  jar["baara-session"] = owner.token;
  const cut = await connectionsRoute.DELETE(new Request(`${ORIGIN}/api/assistant-connections?id=${seen.connections[0].id}`, { method: "DELETE", headers: { origin: ORIGIN } }));
  delete jar["baara-session"];
  assert.equal(cut.status, 200);
  assert.equal((await rpc(assistant.access_token, "tools/list")).status, 401);
});

test("jetons : le rafraîchissement remplace les deux jetons, un ancien jeton rejoué coupe la connexion", async () => {
  const owner = await account("Issa", "issa@fixture.test");
  await shopFor(owner.id, owner.email);
  const first = await connect(owner, owner.id, "read");
  assert.equal((await first.exchange()).status, 400, "un code ne sert qu'une fois");
  const refresh = (token: string, clientId = first.clientId) => tokenRoute.POST(new Request(`${ORIGIN}/api/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: token, client_id: clientId }).toString() }));
  assert.equal((await refresh(first.refresh_token, "bfc_" + "0".repeat(32))).status, 400, "un autre client ne peut pas rafraîchir");
  const second = await (await refresh(first.refresh_token)).json() as { access_token: string; refresh_token: string };
  assert.notEqual(second.access_token, first.access_token);
  assert.equal((await rpc(first.access_token, "ping")).status, 401, "l'ancien jeton d'accès ne vaut plus rien");
  assert.equal((await rpc(second.access_token, "ping")).status, 200);
  assert.equal((await refresh(first.refresh_token)).status, 400, "ancien jeton de rafraîchissement rejoué");
  assert.equal((await rpc(second.access_token, "ping")).status, 401, "connexion coupée par précaution");
  assert.equal((await refresh(second.refresh_token)).status, 400);

  // Jeton d'accès expiré.
  const third = await connect(owner, owner.id, "read");
  await env.DB.prepare("UPDATE assistant_connections SET access_expires_at = ? WHERE access_hash = ?").bind(new Date(Date.now() - 1000).toISOString(), await hashSessionToken(third.access_token)).run();
  assert.equal((await rpc(third.access_token, "ping")).status, 401);
  // Aucun jeton n'est stocké en clair.
  const stored = JSON.stringify((await env.DB.prepare("SELECT * FROM assistant_connections").all()).results) + JSON.stringify((await env.DB.prepare("SELECT * FROM oauth_auth_codes").all()).results);
  for (const secret of [first.access_token, first.refresh_token, second.refresh_token, third.access_token, first.code]) assert.ok(!stored.includes(secret));
});

test("deux appareils : une vente de l'assistant et une modification du téléphone ne s'écrasent pas", async () => {
  const owner = await account("Nadia", "nadia@fixture.test");
  await shopFor(owner.id, owner.email);
  const assistant = await connect(owner, owner.id, "write");
  const syncRoute = await import("../app/api/sync/route.ts");
  // Le téléphone a chargé la boutique, puis l'assistant vend.
  jar["baara-session"] = owner.token;
  const loaded = await (await syncRoute.GET(new Request(`${ORIGIN}/api/sync`))).json() as { snapshot: { products: Array<{ stock: number }> }; updatedAt: string };
  delete jar["baara-session"];
  assert.ok(!(await call(assistant.access_token, "enregistrer_vente", { articles: [{ produit_id: 1, quantite: 3 }], mode_paiement: "Espèces" })).failed);
  // Le téléphone envoie sa copie d'avant : refus explicite, la vente de l'assistant reste.
  jar["baara-session"] = owner.token;
  const stale = await syncRoute.PUT(new Request(`${ORIGIN}/api/sync`, { method: "PUT", headers: { "content-type": "application/json", "x-barafor-shop": owner.id, "x-barafor-version": loaded.updatedAt }, body: JSON.stringify(loaded.snapshot) }));
  delete jar["baara-session"];
  assert.equal(stale.status, 409);
  const copy = await copyOf(owner.id);
  assert.equal(copy.sales.length, 1);
  assert.equal(copy.products[0].stock, 7);
});
