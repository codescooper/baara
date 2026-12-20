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
  PRODUCT_UNITS,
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
  // Un achat de marchandises ne pèse pas une seconde fois sur le résultat : son coût est
  // déjà compté dans le coût d'achat des articles vendus.
  assert.equal(calculateProfit(todaysSales(sales, now), [...todaysExpenses(expenses, now), { amount: 50000, category: "Achats" }]), -200);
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
  assert.match(helper, /response\.text\(\)/);
  assert.match(helper, /Le service ne répond pas correctement/);
  assert.match(signIn, /readApiJson/);
  assert.doesNotMatch(signIn, /response\.json\(\)/);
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
  assert.match(auth, /readSessionToken\(cookieStore\)/);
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
  const invites = await readFile(new URL("../app/api/beta-invites/route.ts", import.meta.url), "utf8");
  const inviteCodes = await readFile(new URL("../app/lib/beta-invites.ts", import.meta.url), "utf8");
  const pilot = await readFile(new URL("../app/components/PilotDashboard.tsx", import.meta.url), "utf8");
  assert.match(invites, /datetime\('now', '\+14 days'\)/);
  assert.match(inviteCodes, /BARAFOR-/);
  assert.match(pilot, /Copier le message complet/);
  assert.match(pilot, /mode=register&invitation=/);
});

test("product QR identifiers survive product edits and support both print formats", async () => {
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  const qr = await readFile(new URL("../app/components/QrLabels.tsx", import.meta.url), "utf8");
  assert.match(stock, /qrId: crypto\.randomUUID\(\)/);
  assert.match(qr, /product\.qrId/);
  assert.match(qr, /Feuille A4 à découper/);
  assert.match(qr, /Petite imprimante 40 × 30 mm/);
  assert.match(qr, /Test d’impression activé/);
  assert.match(qr, /const canPrint = !tooLong\.size && Boolean\(publicOrigin\) && chosen\.length > 0 && chosen\.every/);
  assert.doesNotMatch(qr, /Impression bloquée/);
});

test("the product form supports baskets and a custom unit", async () => {
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  assert.ok(PRODUCT_UNITS.includes("panier"));
  assert.match(stock, /Autre unité…/);
  assert.match(stock, /Nom de l’unité personnalisée/);
});

test("shared shop health is read-only and revocable", async () => {
  const shareApi = await readFile(new URL("../app/api/share/route.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../app/partage/[token]/page.tsx", import.meta.url), "utf8");
  assert.match(shareApi, /enabled=0/);
  assert.match(shareApi, /randomHex\(32\)/);
  assert.match(page, /LECTURE SEULE/);
  assert.match(page, /À DÉCIDER/);
  assert.doesNotMatch(page, /updateProducts|updateSales|updateCredits/);
  const missing = await readFile(new URL("../app/partage/[token]/not-found.tsx", import.meta.url), "utf8");
  assert.match(missing, /Ce tableau n.*est plus disponible/);
});

test("phase one UX keeps required fields and shortcuts explicit", async () => {
  const credits = await readFile(new URL("../app/components/Credits.tsx", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../app/components/Dashboard.tsx", import.meta.url), "utf8");
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(credits, /Obligatoire pour retrouver le client/);
  assert.match(credits, /type="tel"/);
  assert.match(dashboard, /permissions\.manageCatalog \? "Ajouter un produit" : "Consulter le stock"/);
  assert.match(layout, /metadataBase: new URL/);
  assert.match(layout, /https:\/\/baara\.awema\.cloud/);
});

test("first use guidance is scoped, persistent and available again from help", async () => {
  const guides = await readFile(new URL("../app/lib/feature-guides.ts", import.meta.url), "utf8");
  const hook = await readFile(new URL("../app/hooks/useGuidedOnboarding.ts", import.meta.url), "utf8");
  const modal = await readFile(new URL("../app/components/FeatureGuide.tsx", import.meta.url), "utf8");
  const checklist = await readFile(new URL("../app/components/ShopSetupChecklist.tsx", import.meta.url), "utf8");
  const help = await readFile(new URL("../app/components/HelpCenter.tsx", import.meta.url), "utf8");
  for (const view of ["accueil", "stock", "qr", "caisse", "depenses", "credit", "equipe", "journal", "outils", "partage", "aide"]) {
    assert.match(guides, new RegExp(`${view}:`));
  }
  assert.match(hook, /barafor-guides:v\$\{VERSION\}:\$\{identityKey\}/);
  assert.match(hook, /localStorage\.setItem/);
  assert.match(modal, /PREMIÈRE UTILISATION/);
  assert.match(modal, /Écouter cette explication/);
  assert.match(checklist, /PRÉPARER MA BOUTIQUE/);
  assert.match(checklist, /Faire maintenant/);
  assert.match(help, /Revoir une explication/);
});

test("cashier stock corrections require a reason and a server-side limit", async () => {
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../app/components/BaaraApp.tsx", import.meta.url), "utf8");
  const sync = await readFile(new URL("../app/api/sync/route.ts", import.meta.url), "utf8");
  const events = await readFile(new URL("../app/api/events/route.ts", import.meta.url), "utf8");
  assert.match(stock, /Pourquoi cette correction/);
  assert.match(stock, /reason\.trim\(\)\.length < 5/);
  assert.match(app, /state\.role === "cashier" \? 10/);
  assert.match(sync, /limitCashierStock/);
  assert.match(sync, /Math\.abs\(manualDelta\) > 10/);
  assert.match(events, /body\.eventType === "stock" \? access\.permissions\.adjustStock/);
});

test("testers can read the status and response to their own feedback", async () => {
  const route = await readFile(new URL("../app/api/feedback/route.ts", import.meta.url), "utf8");
  const help = await readFile(new URL("../app/components/HelpCenter.tsx", import.meta.url), "utf8");
  assert.match(route, /WHERE owner_id = \?/);
  assert.match(route, /response=COALESCE\(\?, response\)/);
  assert.match(route, /RETURNING id, status, response, updated_at/);
  assert.match(help, /Vos messages et nos réponses/);
  assert.match(help, /Réponse BARAFOR/);
});

test("product photos are private, durable and keep an emoji fallback", async () => {
  const picker = await readFile(new URL("../app/components/ProductMediaPicker.tsx", import.meta.url), "utf8");
  const visual = await readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8");
  const hosting = await readFile(new URL("../server/runtime.ts", import.meta.url), "utf8");
  assert.match(picker, /Chercher : tomate, savon/);
  assert.match(visual, /product\.imageUrl/);
  assert.match(visual, /product\.emoji/);
  assert.match(hosting, /new LocalBucket/);
});

test("stock controls remain inside the panel at tablet and phone widths", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /grid-template-areas:"visual product availability actions"/);
  assert.match(css, /grid-template-areas:"visual product actions" "visual availability actions"/);
  assert.match(css, /grid-template-areas:"visual product" "visual availability" "\. actions"/);
  assert.match(css, /\.stock-actions \.stock-adjust-button\{width:auto;[^}]*white-space:nowrap/);
  assert.match(css, /\.stock-actions\{[^}]*flex-wrap:wrap/);
});

test("the cashier scanner adds a shop product and camera access stays same-origin", async () => {
  const cashier = await readFile(new URL("../app/components/Cashier.tsx", import.meta.url), "utf8");
  const scanner = await readFile(new URL("../app/components/QrScannerModal.tsx", import.meta.url), "utf8");
  const worker = await readFile(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(cashier, /Scanner un QR/);
  // Recognition and the checkout decision live in app/lib/qr-codes.ts (tests/qr-commun.test.ts).
  assert.match(scanner, /readBaraforCode\(raw\)/);
  assert.match(cashier, /cashierScan\(code, products, onAdd, onOpenRepair\)/);
  assert.match(worker, /camera=\(self\)/);
  assert.doesNotMatch(worker, /camera=\(\)/);
});

test("completed sales receive a durable public QR receipt", async () => {
  const cart = await readFile(new URL("../app/hooks/useCart.ts", import.meta.url), "utf8");
  const receiptApi = await readFile(new URL("../app/api/receipts/route.ts", import.meta.url), "utf8");
  const receiptPage = await readFile(new URL("../app/recu/[token]/page.tsx", import.meta.url), "utf8");
  const receiptModal = await readFile(new URL("../app/components/ReceiptModal.tsx", import.meta.url), "utf8");
  const migration = await readFile(new URL("../drizzle/0007_tense_redwing.sql", import.meta.url), "utf8");
  assert.match(cart, /qrToken: crypto\.randomUUID\(\)/);
  assert.match(receiptApi, /getChatGPTUser/);
  assert.match(receiptApi, /ON CONFLICT\(qr_token\)/);
  assert.match(receiptPage, /REÇU VÉRIFIÉ PAR BARAFOR/);
  assert.match(receiptPage, /Reçu annulé/);
  assert.match(receiptModal, /\/recu\/\$\{receipt\.qrToken\}/);
  assert.match(migration, /CREATE TABLE `receipt_qr_catalog`/);
});

test("admin pilotage remains visible when sync falls back and on mobile", async () => {
  const topbar = await readFile(new URL("../app/components/Topbar.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../app/components/BaaraApp.tsx", import.meta.url), "utf8");
  assert.match(topbar, /Ouvrir le pilotage et inviter des testeurs/);
  assert.match(app, /onOpenPilotage=\{\(\) => setView\("pilotage"\)\}/);
});

test("shop subaccounts are role-scoped and never receive purchase costs", async () => {
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const access = await readFile(new URL("../app/lib/shop-access.ts", import.meta.url), "utf8");
  const permissions = await readFile(new URL("../app/lib/permissions.ts", import.meta.url), "utf8");
  const team = await readFile(new URL("../app/api/team/route.ts", import.meta.url), "utf8");
  const stock = await readFile(new URL("../app/components/Stock.tsx", import.meta.url), "utf8");
  assert.match(schema, /shop_members/);
  assert.match(access, /permissionsForRole\(role, overrides\)/);
  assert.match(permissions, /viewSensitiveFinance: false/);
  assert.match(team, /Seul le propriétaire peut gérer l’équipe/);
  assert.match(stock, /showCost &&/);
});
