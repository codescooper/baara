import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { parseBackup } from "../app/lib/backup.ts";
import {
  hashPassword,
  hashSessionToken,
  randomHex,
  secureEqual,
} from "../app/lib/auth-crypto.ts";
import {
  calculateProfit,
  clampCartQuantity,
  decrementStock,
  restoreSaleStock,
  todaysExpenses,
  todaysSales,
} from "../app/lib/utils.ts";
import type { Product, Receipt } from "../app/types.ts";

const product: Product = {
  id: 7,
  name: "Riz",
  emoji: "🍚",
  price: 1000,
  cost: 600,
  stock: 10,
  min: 2,
  unit: "sac",
};

test("a completed sale is bounded by stock and can restore the exact product", () => {
  assert.equal(clampCartQuantity(12, product.stock), 10);
  assert.equal(clampCartQuantity(-2, product.stock), 0);

  const sale: Receipt = {
    id: "BA-TEST",
    items: [{ productId: 7, name: "Ancien nom", qty: 3, price: 1000, cost: 600 }],
    total: 3000,
    method: "Espèces",
    date: "09 sept. 10:00",
    createdAt: "2026-09-09T08:00:00.000Z",
  };
  const decremented = decrementStock([product], { 7: 3 });
  assert.equal(decremented[0].stock, 7);
  assert.equal(restoreSaleStock(decremented, sale)[0].stock, 10);
});

test("daily figures exclude older records and retain losses", () => {
  const now = new Date(2026, 8, 9, 12);
  const current = new Date(2026, 8, 9, 9).toISOString();
  const previous = new Date(2026, 8, 8, 9).toISOString();
  const sales: Receipt[] = [
    { id: "1", items: [{ qty: 1, name: "Riz", price: 1000, cost: 900 }], total: 1000, method: "Espèces", date: "", createdAt: current },
    { id: "2", items: [], total: 5000, method: "Espèces", date: "", createdAt: previous },
  ];
  const expenses = [
    { id: 1, label: "Transport", category: "Transport", amount: 300, createdAt: current },
    { id: 2, label: "Ancienne", category: "Autre", amount: 5000, createdAt: previous },
  ];
  assert.equal(todaysSales(sales, now).length, 1);
  assert.equal(todaysExpenses(expenses, now).length, 1);
  assert.equal(calculateProfit(todaysSales(sales, now), todaysExpenses(expenses, now)), -200);
});

test("backup validation rejects malformed business data", () => {
  const valid = {
    format: "baara-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    shop: { name: "Boutique", country: "Mali", currency: "FCFA", language: "Français", activity: "Commerce" },
    products: [product],
    expenses: [],
    sales: [],
    credits: [],
  };
  assert.equal(parseBackup(JSON.stringify(valid)).shop?.name, "Boutique");
  assert.throws(() => parseBackup(JSON.stringify({ ...valid, products: [{ id: 1 }] })));
});

test("passwords and session tokens are stored as one-way hashes", async () => {
  const salt = randomHex(16);
  const first = await hashPassword("MotDePasse-2026!", salt);
  const same = await hashPassword("MotDePasse-2026!", salt);
  const different = await hashPassword("AutreMotDePasse-2026!", salt);

  assert.equal(salt.length, 32);
  assert.equal(first.length, 64);
  assert.ok(secureEqual(first, same));
  assert.ok(!secureEqual(first, different));
  assert.notEqual(await hashSessionToken("session-brute"), "session-brute");

  const cryptoSource = await readFile(new URL("../app/lib/auth-crypto.ts", import.meta.url), "utf8");
  assert.match(cryptoSource, /PASSWORD_ITERATIONS = 100_000/);
});

test("empty or invalid API responses become readable errors", async () => {
  const helper = await readFile(new URL("../app/lib/http.ts", import.meta.url), "utf8");
  const signIn = await readFile(new URL("../app/connexion/LocalSignIn.tsx", import.meta.url), "utf8");
  const register = await readFile(new URL("../app/api/auth/register/route.ts", import.meta.url), "utf8");
  assert.match(helper, /response\.text\(\)/);
  assert.match(helper, /Le service ne répond pas correctement/);
  assert.match(signIn, /readApiJson/);
  assert.doesNotMatch(signIn, /response\.json\(\)/);
  assert.match(register, /Registration failed/);
  assert.match(register, /Response\.json\(\{ error:/);
});

test("the service worker never caches authenticated APIs", async () => {
  const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const apiBranch = source.slice(
    source.indexOf('url.pathname.startsWith("/api/")'),
    source.indexOf('e.request.mode === "navigate"')
  );
  assert.doesNotMatch(apiBranch, /caches\.|respondWith/);
});

test("the local preview does not install a stale service worker", async () => {
  const source = await readFile(
    new URL("../app/hooks/useBaaraState.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /hostname === "localhost"/);
  assert.match(source, /serviceWorker" in navigator && !isLocalPreview/);
});

test("the shop header exposes a real logout action", async () => {
  const source = await readFile(
    new URL("../app/components/Topbar.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /action="\/api\/auth\/logout" method="post"/);
  assert.match(source, /\/signout-with-chatgpt\?return_to=%2F/);
});

test("the public landing keeps the boutique and subscription protected", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const boutique = await readFile(new URL("../app/boutique/page.tsx", import.meta.url), "utf8");
  const billing = await readFile(new URL("../app/abonnement/page.tsx", import.meta.url), "utf8");
  const auth = await readFile(
    new URL("../app/chatgpt-auth.ts", import.meta.url),
    "utf8",
  );

  assert.match(page, /Créer ma boutique/);
  assert.match(boutique, /requireChatGPTUser\("\/boutique"\)/);
  assert.match(boutique, /BAARA_BILLING_ENFORCED/);
  assert.match(boutique, /redirect\("\/abonnement"\)/);
  assert.match(billing, /requireChatGPTUser\("\/abonnement"\)/);
  assert.match(auth, /baara-session/);
  assert.match(auth, /getLocalSessionUser/);
  assert.match(auth, /redirect\(`\/connexion\?return_to=/);
});

test("GeniusPay checkout and webhook keep secrets server-side", async () => {
  const provider = await readFile(new URL("../app/lib/geniuspay.ts", import.meta.url), "utf8");
  const webhook = await readFile(new URL("../app/api/webhooks/geniuspay/route.ts", import.meta.url), "utf8");
  assert.match(provider, /X-API-Secret/);
  assert.match(provider, /crypto\.subtle\.sign/);
  assert.match(webhook, /env\.DB\.batch\(operations\)/);
  assert.match(webhook, /eventType === "payment.success"/);
  assert.match(webhook, /current_period_end > CURRENT_TIMESTAMP/);
  assert.match(webhook, /x-webhook-environment/);
  assert.match(webhook, /GENIUSPAY_ENVIRONMENT/);
});

test("public accounts cannot inherit platform or email-based admin privileges", async () => {
  const auth = await readFile(new URL("../app/chatgpt-auth.ts", import.meta.url), "utf8");
  const admin = await readFile(new URL("../app/lib/admin.ts", import.meta.url), "utf8");
  const feedback = await readFile(new URL("../app/api/feedback/route.ts", import.meta.url), "utf8");
  assert.match(auth, /BAARA_ALLOW_PLATFORM_AUTH !== "true"/);
  assert.match(admin, /BAARA_ADMIN_USER_IDS/);
  assert.doesNotMatch(feedback, /codescooper@gmail\.com/);
  assert.match(feedback, /isAdminUserId\(user\.userId\)/);
});

test("the first-use experience gives readable, explicit guidance", async () => {
  const dashboard = await readFile(new URL("../app/components/Dashboard.tsx", import.meta.url), "utf8");
  const onboarding = await readFile(new URL("../app/components/Onboarding.tsx", import.meta.url), "utf8");
  const cashier = await readFile(new URL("../app/components/Cashier.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /ON AVANCE ENSEMBLE/);
  assert.match(onboarding, /ÉTAPE \{step\} SUR 2/);
  assert.match(onboarding, /Écouter les instructions/);
  assert.match(cashier, /1\. Touchez un produit/);
  assert.match(cashier, /aria-pressed/);
});

test("beta invitations are email-bound and can be required", async () => {
  const register = await readFile(new URL("../app/api/auth/register/route.ts", import.meta.url), "utf8");
  const invites = await readFile(new URL("../app/api/beta-invites/route.ts", import.meta.url), "utf8");
  const inviteCodes = await readFile(new URL("../app/lib/beta-invites.ts", import.meta.url), "utf8");
  const pilot = await readFile(new URL("../app/components/PilotDashboard.tsx", import.meta.url), "utf8");
  assert.match(register, /BAARA_BETA_INVITES_REQUIRED|betaInvitesRequired/);
  assert.match(register, /code_hash = \? AND email = \?/);
  assert.match(register, /used_by IS NULL/);
  assert.match(invites, /datetime\('now', '\+14 days'\)/);
  assert.match(inviteCodes, /BARAFOR-/);
  assert.match(pilot, /Copier le message complet/);
  assert.match(pilot, /mode=register&invitation=/);
});

test("product QR identifiers survive product edits and support both print formats", async () => {
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  const qr = await readFile(new URL("../app/components/QrLabels.tsx", import.meta.url), "utf8");
  const sync = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  assert.match(stock, /qrId: crypto\.randomUUID\(\)/);
  assert.match(qr, /product\.qrId/);
  assert.match(qr, /Feuille A4 à découper/);
  assert.match(qr, /Petite imprimante 40 × 30 mm/);
  assert.match(qr, /Test d’impression activé/);
  assert.match(qr, /disabled=\{!chosen\.length \|\| !publicOrigin\}/);
  assert.doesNotMatch(qr, /Impression bloquée/);
  assert.match(sync, /product_qr_catalog/);
});

test("shared shop health is read-only and revocable", async () => {
  const shareApi = await readFile(new URL("../app/api/share/route.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../app/partage/[token]/page.tsx", import.meta.url), "utf8");
  assert.match(shareApi, /enabled=0/);
  assert.match(shareApi, /randomHex\(32\)/);
  assert.match(page, /LECTURE SEULE/);
  assert.match(page, /À DÉCIDER/);
  assert.doesNotMatch(page, /updateProducts|updateSales|updateCredits/);
});

test("testers can read the status and response to their own feedback", async () => {
  const route = await readFile(new URL("../app/api/feedback/route.ts", import.meta.url), "utf8");
  const help = await readFile(new URL("../app/components/HelpCenter.tsx", import.meta.url), "utf8");
  assert.match(route, /WHERE owner_id = \?/);
  assert.match(route, /response=\?/);
  assert.match(help, /Vos messages et nos réponses/);
  assert.match(help, /Réponse BARAFOR/);
});

test("product photos are private, durable and keep an emoji fallback", async () => {
  const upload = await readFile(new URL("../app/api/product-images/route.ts", import.meta.url), "utf8");
  const image = await readFile(new URL("../app/api/product-images/[id]/route.ts", import.meta.url), "utf8");
  const picker = await readFile(new URL("../app/components/ProductMediaPicker.tsx", import.meta.url), "utf8");
  const visual = await readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8");
  const hosting = await readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8");
  assert.match(upload, /getChatGPTUser/);
  assert.match(upload, /product-images\/\$\{access\.ownerId\}/);
  assert.match(image, /product-images\/\$\{access\.ownerId\}/);
  assert.match(image, /Cache-Control.*private/);
  assert.match(picker, /Chercher : tomate, savon/);
  assert.match(visual, /product\.imageUrl/);
  assert.match(visual, /product\.emoji/);
  assert.match(hosting, /"r2": "BUCKET"/);
});

test("stock controls remain inside the panel at tablet and phone widths", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /grid-template-columns:50px minmax\(130px,1fr\).*minmax\(136px,auto\)/);
  assert.match(css, /@media\(max-width:1120px\)/);
  assert.match(css, /\.stock-actions\{grid-column:2;justify-self:start/);
  assert.match(css, /\.table-panel\{overflow:hidden\}/);
});

test("the cashier scanner adds a shop product and camera access stays same-origin", async () => {
  const cashier = await readFile(new URL("../app/components/Cashier.tsx", import.meta.url), "utf8");
  const scanner = await readFile(new URL("../app/components/QrScannerModal.tsx", import.meta.url), "utf8");
  const worker = await readFile(new URL("../worker/index.ts", import.meta.url), "utf8");
  assert.match(cashier, /Scanner un QR/);
  assert.match(scanner, /pathname\.match\(\/\^\\\/qr/);
  assert.match(scanner, /productsRef\.current\.find/);
  assert.match(scanner, /onAddRef\.current\(product\.id\)/);
  assert.match(scanner, /Ce produit n’appartient pas à cette boutique/);
  assert.match(worker, /camera=\(self\)/);
  assert.doesNotMatch(worker, /camera=\(\)/);
});

test("completed sales receive a durable public QR receipt", async () => {
  const cart = await readFile(new URL("../app/hooks/useCart.ts", import.meta.url), "utf8");
  const sync = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  const receiptApi = await readFile(new URL("../app/api/receipts/route.ts", import.meta.url), "utf8");
  const receiptPage = await readFile(new URL("../app/recu/[token]/page.tsx", import.meta.url), "utf8");
  const receiptModal = await readFile(new URL("../app/components/ReceiptModal.tsx", import.meta.url), "utf8");
  const migration = await readFile(new URL("../drizzle/0007_tense_redwing.sql", import.meta.url), "utf8");
  assert.match(cart, /qrToken: crypto\.randomUUID\(\)/);
  assert.match(sync, /syncReceiptCatalog/);
  assert.match(receiptApi, /getChatGPTUser/);
  assert.match(receiptApi, /ON CONFLICT\(qr_token\)/);
  assert.match(receiptPage, /REÇU VÉRIFIÉ PAR BARAFOR/);
  assert.match(receiptPage, /Reçu annulé/);
  assert.match(receiptModal, /\/recu\/\$\{receipt\.qrToken\}/);
  assert.match(migration, /CREATE TABLE `receipt_qr_catalog`/);
});

test("admin pilotage remains visible when sync falls back and on mobile", async () => {
  const sync = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  const topbar = await readFile(new URL("../app/components/Topbar.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../app/components/BaaraApp.tsx", import.meta.url), "utf8");
  assert.match(sync, /isAdmin: isAdminUserId\(user\.userId\)/);
  assert.match(topbar, /Ouvrir le pilotage et inviter des testeurs/);
  assert.match(app, /onOpenPilotage=\{\(\) => setView\("pilotage"\)\}/);
});

test("shop subaccounts are role-scoped and never receive purchase costs", async () => {
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const access = await readFile(new URL("../app/lib/shop-access.ts", import.meta.url), "utf8");
  const permissions = await readFile(new URL("../app/lib/permissions.ts", import.meta.url), "utf8");
  const sync = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  const team = await readFile(new URL("../app/api/team/route.ts", import.meta.url), "utf8");
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  assert.match(schema, /shop_members/);
  assert.match(access, /permissionsForRole\(role, overrides\)/);
  assert.match(permissions, /viewSensitiveFinance: false/);
  assert.match(sync, /snapshotForPermissions/);
  assert.match(sync, /cost: 0/);
  assert.match(sync, /mergeStaffSnapshot/);
  assert.match(team, /Seul le propriétaire peut gérer l’équipe/);
  assert.match(stock, /showCost &&/);
});
