import {legacyExpenseDraftId} from "../../../server/backdated-expense-id";
import { splitLegacyExpenses } from "../../lib/backdated-expense";
import { shopTimeZone } from "../../lib/shop-time";
import { readBoundedBody } from "../../lib/upload-guard";
import { withKeyLock } from "../../../server/locks.ts";
import { isSameOrigin } from "../../lib/local-auth";
import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { appendAccessAudit } from "../../lib/access-audit";
import type { ShopPermissions, ShopRole } from "../../types";
import { recentSales } from "../../lib/sales-window";
import { closeSaleCredits } from "../../lib/credit-ledger";
import type { Credit } from "../../types";
import { archivedSaleIds, archiveCancellationStatements, archiveStatements } from "../../lib/sales-archive";
import { assistantAuditNote } from "../../lib/assistant/acting-identity";

const MAX_PAYLOAD = 750_000;
// A device names each push; one whose answer was lost later asks which of its pushes
// were applied, and merges from that push instead of counting its changes twice (AUDIT P1-1).
const PUSH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEEP_PUSHES = 50;
async function appliedPushes(ownerId: string, header: string | null) {
  const ids = (header || "").split(",").map((id) => id.trim()).filter((id) => PUSH_ID.test(id)).slice(0, 5);
  const applied: string[] = [];
  for (const id of ids) if (await env.DB.prepare("SELECT 1 AS present FROM sync_pushes WHERE owner_id = ? AND push_id = ?").bind(ownerId, id).first()) applied.push(id);
  return applied;
}
type Snapshot = {
  shop?: { name: string; currency: string; country?: string };
  products?: Array<{ id: number; name: string; emoji?: string; imageUrl?: string; price: number; cost?: number; stock?: number; min?: number; unit: string; qrId?: string }>;
  sales?: Array<{ id: string; qrToken?: string; total: number; method: string; createdAt?: string; cancelled?: boolean; items: Array<{ productId?: number; name: string; qty: number; price: number; cost?: number; listPrice?: number }> }>;
  expenses?: unknown[];
  credits?: unknown[];
  [key: string]: unknown;
};

const publicUser = (user: Awaited<ReturnType<typeof getChatGPTUser>> & {}, access: { ownerId: string; role: ShopRole; permissions: ShopPermissions }) => ({
  shopId: access.ownerId,
  email: user.email,
  name: user.displayName,
  provider: user.authProvider,
  isAdmin: isAdminUserId(user.userId),
  role: access.role,
  permissions: access.permissions,
});

function snapshotForPermissions(snapshot: Snapshot, permissions: ShopPermissions): Snapshot {
  const safe = {
    ...snapshot,
    products: snapshot.products?.map((product) => ({ ...product, cost: 0 })),
    sales: snapshot.sales?.map((sale) => ({ ...sale, items: sale.items.map((item) => ({ ...item, cost: undefined })) })),
  };
  return {
    ...safe,
    sales: permissions.viewDailyBalance || permissions.cancelSales ? safe.sales : [],
    expenses: permissions.manageExpenses || permissions.viewDailyBalance ? safe.expenses : [],
    credits: permissions.manageCredits ? safe.credits : [],
  };
}

// Product photos must be images uploaded to this application: an outside address would
// reveal every viewer's IP address, a crafted path could hit another API route.
const PRODUCT_IMAGE = /^\/api\/product-images\/[0-9a-f-]{36}$/i;
const safeImageUrl = (value: unknown) => typeof value === "string" && PRODUCT_IMAGE.test(value) ? value : undefined;
function withSafeImages(snapshot: Snapshot): Snapshot {
  return { ...snapshot, products: snapshot.products?.map((product) => ({ ...product, imageUrl: safeImageUrl(product.imageUrl) })) };
}

// Only recent sales stay in the shop copy; older ones are in the sales history.
const withRecentSales = (snapshot: Snapshot): Snapshot => snapshot.sales ? { ...snapshot, sales: recentSales(snapshot.sales) } : snapshot;

// A sale sent by a member's phone (AUDIT P1-12): the server keeps what was agreed at the
// counter (the seller may negotiate a price) but recomputes what the phone could get wrong
// or bend. Quantities are whole numbers except for kg / litre, prices whole and positive,
// the total is the sum of the lines, the product name and cost come from the catalogue, the
// catalogue price is kept beside a negotiated one (listPrice) so the owner sees the
// discount, and an implausible date (future, or older than 30 days) becomes the time the
// server received it.
type SaleRow = NonNullable<Snapshot["sales"]>[number];
type CatalogRow = NonNullable<Snapshot["products"]>[number];
const DIVISIBLE = new Set(["kg", "litre"]);
function checkedStaffSale(sale: SaleRow, catalog: Map<number, CatalogRow>, costs: Map<number, number>, now = Date.now()): SaleRow {
  const items = (Array.isArray(sale.items) ? sale.items : []).flatMap((item) => {
    const product = item.productId ? catalog.get(item.productId) : undefined;
    const divisible = DIVISIBLE.has(String(product?.unit || "").trim().toLowerCase());
    const rawQty = Number(item.qty);
    const qty = divisible ? Math.round(rawQty * 1000) / 1000 : Math.round(rawQty);
    const price = Math.round(Number(item.price));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000 || !Number.isFinite(price) || price < 1 || price > 1_000_000_000) return [];
    return [{
      ...item,
      name: product ? product.name : String(item.name || "Article").slice(0, 160),
      qty,
      price,
      cost: item.productId ? costs.get(item.productId) || 0 : 0,
      ...(product && Number.isFinite(product.price) && product.price !== price ? { listPrice: product.price } : {}),
    }];
  });
  const claimed = Date.parse(String(sale.createdAt ?? ""));
  const createdAt = Number.isFinite(claimed) && claimed <= now + 120_000 && claimed >= now - 30 * 86_400_000 ? new Date(claimed).toISOString() : new Date(now).toISOString();
  return { ...sale, cancelled: false, items, total: items.reduce((sum, item) => sum + Math.round(item.price * item.qty), 0), createdAt };
}

function mergeStaffSnapshot(incoming: Snapshot, current: Snapshot, permissions: ShopPermissions, archived: Set<string>): Snapshot {
  const currentProducts = new Map((current.products || []).map((product) => [product.id, product]));
  // A sale already in the history (sent again by a device holding an old copy) is not new.
  const currentSales = new Map<string, unknown>([...(current.sales || []).map((sale) => [sale.id, sale] as const), ...[...archived].map((id) => [id, true] as const)]);
  // Without the stock right, stock only moves through sales recorded here: the server
  // removes the quantities of the new sales instead of trusting the stock sent.
  const soldNow = new Map<number, number>();
  for (const sale of incoming.sales || []) {
    if (currentSales.has(sale.id) || sale.cancelled) continue;
    for (const item of sale.items || []) {
      if (item.productId && Number.isFinite(item.qty)) soldNow.set(item.productId, (soldNow.get(item.productId) || 0) + Math.max(0, item.qty));
    }
  }
  const incomingProducts = new Map((incoming.products || []).map((product) => [product.id, product]));
  const productIds = permissions.manageCatalog ? [...incomingProducts.keys()] : [...currentProducts.keys()];
  const products = productIds.flatMap((id) => {
    const existing = currentProducts.get(id);
    const candidate = incomingProducts.get(id);
    if (!candidate) return existing ? [existing] : [];
    if (!existing && !permissions.manageCatalog) return [];
    const base = existing || candidate;
    return [{
      ...base,
      ...(permissions.manageCatalog ? { name: candidate.name, emoji: candidate.emoji, imageUrl: candidate.imageUrl, price: candidate.price, min: candidate.min, unit: candidate.unit } : {}),
      ...(permissions.manageQr ? { qrId: candidate.qrId } : {}),
      ...(permissions.adjustStock ? { stock: candidate.stock } : permissions.sell && existing ? { stock: Math.max(0, (Number(existing.stock) || 0) - (soldNow.get(id) || 0)) } : {}),
      cost: existing?.cost || 0,
    }];
  });
  const productCosts = new Map(products.map((product) => [product.id, product.cost || 0]));
  const catalog = new Map((current.products || []).map((product) => [product.id, product]));
  const newSales = permissions.sell ? (incoming.sales || []).filter((sale) => !currentSales.has(sale.id)).map((sale) => checkedStaffSale(sale, catalog, productCosts)) : [];
  const sales = [
    ...newSales,
    ...(current.sales || []).map((sale) => {
      const candidate = (incoming.sales || []).find((item) => item.id === sale.id);
      return permissions.cancelSales && candidate ? { ...sale, cancelled: candidate.cancelled === true } : sale;
    }),
  ];
  return {
    ...current,
    products,
    sales,
    expenses: permissions.manageExpenses ? incoming.expenses || current.expenses : current.expenses,
    credits: permissions.manageCredits ? incoming.credits || current.credits : current.credits,
  };
}

// The cashier profile may correct stock by at most 10 units. A larger correction is not
// applied (the stock only follows the sales) but the sales themselves are always kept:
// refusing the whole copy used to leave every later sale stuck on the phone.
function limitCashierStock(incoming: Snapshot, current: Snapshot, archived: Set<string>): { snapshot: Snapshot; corrected: string[] } {
  const currentProducts = new Map((current.products || []).map((product) => [product.id, product]));
  const currentSales = new Set([...(current.sales || []).map((sale) => sale.id), ...archived]);
  const sold = new Map<number, number>();
  for (const sale of incoming.sales || []) {
    if (currentSales.has(sale.id) || sale.cancelled) continue;
    for (const item of sale.items || []) {
      if (!item.productId || !Number.isFinite(item.qty)) continue;
      sold.set(item.productId, (sold.get(item.productId) || 0) + Math.max(0, Math.round(item.qty * 1000) / 1000));
    }
  }
  const limited = new Map<number, number>();
  for (const candidate of incoming.products || []) {
    const existing = currentProducts.get(candidate.id);
    if (!existing) continue;
    const before = Number(existing.stock) || 0;
    const after = Number(candidate.stock);
    if (!Number.isFinite(after)) continue;
    const expectedAfterSales = Math.max(0, before - (sold.get(candidate.id) || 0));
    const manualDelta = Math.round(after - expectedAfterSales);
    if (Math.abs(manualDelta) > 10) limited.set(candidate.id, expectedAfterSales);
  }
  if (!limited.size) return { snapshot: incoming, corrected: [] };
  return {
    snapshot: { ...incoming, products: (incoming.products || []).map((product) => limited.has(product.id) ? { ...product, stock: limited.get(product.id) } : product) },
    corrected: (incoming.products || []).filter((product) => limited.has(product.id)).map((product) => currentProducts.get(product.id)?.name || product.name),
  };
}

// Public receipts are written once, for new sales only, and can then only be cancelled.
// Rewriting them from a synced copy let a seller turn a cancelled receipt back into a
// "verified payment" by reusing its QR token in a new sale.
type CatalogProduct = NonNullable<Snapshot["products"]>[number];
const catalogReady = (product: CatalogProduct) => Number.isInteger(product.id) && typeof product.name === "string" && typeof product.price === "number" && typeof product.unit === "string" && /^[0-9a-f-]{20,64}$/i.test(product.qrId || "");
const catalogKey = (product: CatalogProduct) => JSON.stringify([product.qrId, product.name, product.price, product.unit]);

/** Number of public product QR rows the catalog should hold for this copy. */
const expectedCatalogSize = (body: Snapshot) => new Set((body.products || []).filter(catalogReady).map((product) => product.qrId)).size;

// Only the products whose public QR card changed are written (AUDIT P1-6): rewriting the
// whole catalog at each synchronisation cost one write per product per sale. A full
// rewrite still happens when the shop's name or currency changes, or when the stored
// catalog no longer matches the copy (first sync, or a shop over the former 500 cap).
function catalogStatements(ownerId: string, current: Snapshot, body: Snapshot, receiptSales: NonNullable<Snapshot["sales"]>, cancelledIds: string[], catalogRows: number) {
  const statements: ReturnType<typeof env.DB.prepare>[] = [];
  if (!body.shop) return statements;
  const full = catalogRows !== expectedCatalogSize(current) || current.shop?.name !== body.shop.name || current.shop?.currency !== body.shop.currency;
  const before = new Map((current.products || []).filter(catalogReady).map((product) => [product.id, product]));
  const after = new Map((body.products || []).filter(catalogReady).map((product) => [product.id, product]));
  if (full) statements.push(env.DB.prepare("UPDATE product_qr_catalog SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ?").bind(ownerId));
  else {
    // A product removed, or whose QR changed, stops answering on its old QR.
    for (const [id, product] of before) {
      if (after.get(id)?.qrId === product.qrId) continue;
      statements.push(env.DB.prepare("UPDATE product_qr_catalog SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND qr_id = ?").bind(ownerId, product.qrId));
    }
  }
  for (const product of after.values()) {
    const previous = before.get(product.id);
    if (!full && previous && catalogKey(previous) === catalogKey(product)) continue;
    // A changed QR must remove the old (owner,product) key before inserting the new one.
    statements.push(env.DB.prepare("DELETE FROM product_qr_catalog WHERE owner_id = ? AND product_id = ? AND qr_id <> ?").bind(ownerId, product.id, product.qrId));
    statements.push(env.DB.prepare("INSERT INTO product_qr_catalog(qr_id, owner_id, product_id, product_name, shop_name, price, currency, unit, active, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP) ON CONFLICT(qr_id) DO UPDATE SET product_name=excluded.product_name, shop_name=excluded.shop_name, price=excluded.price, currency=excluded.currency, unit=excluded.unit, active=1, updated_at=CURRENT_TIMESTAMP WHERE product_qr_catalog.owner_id=excluded.owner_id").bind(product.qrId, ownerId, product.id, product.name.slice(0,160), body.shop.name.slice(0,160), Math.max(0,Math.round(product.price)), body.shop.currency.slice(0,12), product.unit.slice(0,40)));
  }
  for (const receipt of receiptSales.slice(0, 1000)) {
    if (typeof receipt.id !== "string" || !/^[0-9a-f-]{36}$/i.test(receipt.qrToken || "") || typeof receipt.total !== "number" || typeof receipt.method !== "string" || typeof receipt.createdAt !== "string" || !Array.isArray(receipt.items)) continue;
    statements.push(env.DB.prepare("INSERT INTO receipt_qr_catalog(qr_token, owner_id, receipt_id, shop_name, currency, total, payment_method, items_json, cancelled, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING").bind(receipt.qrToken,ownerId,receipt.id.slice(0,80),body.shop.name.slice(0,160),body.shop.currency.slice(0,12),Math.max(0,Math.round(receipt.total)),receipt.method.slice(0,40),JSON.stringify(receipt.items.slice(0,100).map(({name,qty,price})=>({name:name.slice(0,160),qty,price}))),receipt.cancelled?1:0,receipt.createdAt));
  }
  for (const id of cancelledIds.slice(0, 1000)) {
    statements.push(env.DB.prepare("UPDATE receipt_qr_catalog SET cancelled = 1, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND receipt_id = ? AND cancelled = 0").bind(ownerId, id.slice(0, 80)));
  }
  return statements;
}

// Stock change each product should show from this push's sales alone: a new sale takes
// its quantities out, a cancellation puts them back (restoreSaleStock), a sale created
// and cancelled in the same push leaves nothing.
function stockMovedBySales(current: Snapshot, next: Snapshot, newSales: NonNullable<Snapshot["sales"]>, cancelledIds: string[]) {
  const moves = new Map<number, number>();
  const ids = new Map((current.products || []).map((product) => [product.name, product.id]));
  for (const product of next.products || []) if (!ids.has(product.name)) ids.set(product.name, product.id);
  const move = (sale: NonNullable<Snapshot["sales"]>[number], sign: number) => {
    for (const item of Array.isArray(sale.items) ? sale.items : []) {
      const id = typeof item.productId === "number" ? item.productId : ids.get(item.name);
      const qty = Number(item.qty);
      if (id === undefined || !Number.isFinite(qty)) continue;
      moves.set(id, (moves.get(id) || 0) + sign * qty);
    }
  };
  const fresh = new Set(newSales.map((sale) => sale.id));
  for (const sale of newSales) if (sale.cancelled !== true) move(sale, -1);
  const cancelled = new Set(cancelledIds);
  for (const sale of next.sales || []) if (cancelled.has(sale.id) && !fresh.has(sale.id)) move(sale, 1);
  return moves;
}

async function auditProductChanges(
  current: Snapshot,
  next: Snapshot,
  context: { ownerId: string; memberId?: string; role: ShopRole },
  user: { userId: string; email: string; displayName: string },
  savedAt: string,
  saleMoves: Map<number, number> = new Map(),
) {
  const before = new Map((current.products || []).map((product) => [product.id, product]));
  const after = new Map((next.products || []).map((product) => [product.id, product]));
  const ids = new Set([...before.keys(), ...after.keys()]);
  const stock: Array<{ product: string; before: number; after: number; delta: number }> = [];
  const catalog: Array<{ product: string; change: string; fields?: string[] }> = [];
  const qr: Array<{ product: string; change: string }> = [];

  for (const id of ids) {
    const previous = before.get(id);
    const product = after.get(id);
    if (!previous && product) {
      catalog.push({ product: product.name, change: "ajout" });
      if (product.qrId) qr.push({ product: product.name, change: "QR attribué" });
      continue;
    }
    if (previous && !product) {
      catalog.push({ product: previous.name, change: "suppression" });
      continue;
    }
    if (!previous || !product) continue;
    const oldStock = Number(previous.stock) || 0;
    const newStock = Number(product.stock) || 0;
    // Only the part of the change that sales and cancellations do not explain is a manual
    // adjustment: the ones that reveal a loss or a theft must not drown in sales (AUDIT P1-10).
    const bySales = saleMoves.get(id) || 0;
    let manual = Math.round((newStock - oldStock - bySales) * 1000) / 1000;
    // Selling more than the counted stock stops at zero (decrementStock): not an adjustment.
    if (newStock === 0 && bySales < 0 && manual > 0 && manual <= -bySales) manual = 0;
    if (manual !== 0) stock.push({ product: product.name, before: oldStock, after: newStock, delta: manual, ...(bySales ? { sales: bySales } : {}) });
    const fieldLabels: Array<[keyof typeof product, string]> = [
      ["name", "nom"], ["price", "prix de vente"], ["cost", "prix d’achat"], ["unit", "unité"],
      ["min", "seuil"], ["emoji", "visuel"], ["imageUrl", "photo"],
    ];
    const changed = fieldLabels.filter(([key]) => previous[key] !== product[key]).map(([, label]) => label);
    if (changed.length) catalog.push({ product: product.name, change: "modification", fields: changed });
    if (previous.qrId !== product.qrId) qr.push({ product: product.name, change: product.qrId ? "QR attribué ou renouvelé" : "QR retiré" });
  }

  const common = { ownerId: context.ownerId, memberId: context.memberId, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email };
  if (stock.length) await appendAccessAudit({ ...common, action: "stock_adjusted", reason: `${stock.length} produit${stock.length > 1 ? "s" : ""} · stock ajusté${assistantAuditNote()}`, after: stock.slice(0, 50), metadata: { role: context.role, actorName: user.displayName, savedAt } });
  if (catalog.length) await appendAccessAudit({ ...common, action: "catalog_updated", reason: `${catalog.length} produit${catalog.length > 1 ? "s" : ""} · catalogue modifié${assistantAuditNote()}`, after: catalog.slice(0, 50), metadata: { role: context.role, actorName: user.displayName, savedAt } });
  if (qr.length) await appendAccessAudit({ ...common, action: "qr_updated", reason: `${qr.length} produit${qr.length > 1 ? "s" : ""} · QR modifié${assistantAuditNote()}`, after: qr.slice(0, 50), metadata: { role: context.role, actorName: user.displayName, savedAt } });
}

export async function GET(request?: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  const row = await env.DB.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ payload: string; updated_at: string }>();
  const snapshot = row ? withRecentSales(JSON.parse(row.payload) as Snapshot) : null;
  return Response.json({
    user: publicUser(user, access),
    snapshot: snapshot && !access.permissions.viewSensitiveFinance ? snapshotForPermissions(snapshot, access.permissions) : snapshot,
    updatedAt: row?.updated_at || null,
    appliedPushes: await appliedPushes(access.ownerId, request?.headers.get("x-barafor-pending") ?? null),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (request.headers.get("x-barafor-shop") !== access.ownerId) return Response.json({ error: "La boutique active a changé. Rechargez la page ; votre copie locale reste conservée.", code: "shop_scope_changed" }, { status: 412 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  const bounded = await readBoundedBody(request, MAX_PAYLOAD, 0);
  if (bounded.status === "too-large") return Response.json({ error: "Données trop volumineuses" }, { status: 413 });
  if (bounded.status !== "ok") return Response.json({ error: "Corps illisible" }, { status: 400 });
  let incoming: Snapshot;
  try { incoming = JSON.parse(new TextDecoder().decode(bounded.bytes)) as Snapshot; } catch { return Response.json({ error: "JSON invalide" }, { status: 400 }); }
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return Response.json({ error: "Données invalides" }, { status: 400 });
  return withKeyLock(`sync:${access.ownerId}`, async () => {
  const existing = await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ payload: string }>();
  const currentVersion = await env.DB.prepare("SELECT updated_at FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ updated_at: string }>();
  const expectedVersion = request.headers.get("x-barafor-version");
  // A write without a version is treated as a conflict too: the previous guard only ran
  // when the client claimed a version, so a stale client could overwrite silently
  // (AUDIT D1). The answer carries the server revision and state so the client can show
  // an explicit choice instead of losing data.
  if (currentVersion && expectedVersion !== currentVersion.updated_at) {
    const current = existing ? withRecentSales(JSON.parse(existing.payload) as Snapshot) : null;
    return Response.json({
      error: expectedVersion
        ? "La boutique a été modifiée sur un autre appareil. Choisissez la version à conserver."
        : "Cet appareil doit d'abord charger la dernière version de la boutique. Aucune donnée n'a été écrasée.",
      conflict: true,
      updatedAt: currentVersion.updated_at,
      appliedPushes: await appliedPushes(access.ownerId, request.headers.get("x-barafor-pending")),
      snapshot: current && access.permissions.viewSensitiveFinance ? current : current ? snapshotForPermissions(current, access.permissions) : null,
    }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
  }
  const current = existing ? JSON.parse(existing.payload) as Snapshot : {};
  if (incoming.sales !== undefined && !Array.isArray(incoming.sales)) return Response.json({ error: "Données invalides" }, { status: 400 });
  const currentSales = new Map((current.sales || []).map((sale) => [sale.id, sale]));
  const archived = await archivedSaleIds(access.ownerId, (incoming.sales || []).map((sale) => sale?.id).filter((id): id is string => typeof id === "string" && !currentSales.has(id)).slice(0, 5000));
  let corrected: string[] = [];
  if (access.role === "cashier") ({ snapshot: incoming, corrected } = limitCashierStock(incoming, current, archived));
  const next = withSafeImages(access.role === "owner" ? incoming : mergeStaffSnapshot(incoming, current, access.permissions, archived));
  const expenses = next.expenses===undefined ? undefined :
    Array.isArray(next.expenses) ? splitLegacyExpenses(next.expenses,Array.isArray(current.expenses)?current.expenses:[],new Date(),shopTimeZone(next.shop||current.shop)) : null;
  if(expenses===null || (expenses?.staged.length && (!access.permissions.manageExpenses || !next.shop?.currency || next.shop.currency.length>12)))
    return Response.json({error:"Une dépense de cette copie ne peut pas être mise en brouillon. La copie reste sur votre appareil.",code:"expense_draft_invalid"},{status:422});
  if(expenses)next.expenses=expenses.regular;
  const historicalDrafts=(expenses?.staged||[]).map(row=>{
    const id=legacyExpenseDraftId(access.ownerId,row.id);
    return env.DB.prepare(`INSERT OR IGNORE INTO backdated_expenses(id,owner_id,submitted_by,occurred_on,label,category,amount,currency,reason,status)
      VALUES(?,?,?,?,?,?,?,?,'Ancienne dépense récupérée lors de la synchronisation.','draft')`)
      .bind(id,access.ownerId,user.userId,row.occurredOn,row.label,row.category,row.amount,next.shop?.currency);
  });
  const savedAt = new Date(Math.max(Date.now(), Date.parse(currentVersion?.updated_at || "") + 1 || 0)).toISOString();
  // Every new sale and every cancellation goes to the sales history; the shop copy then
  // keeps only recent sales so it stays small however long the shop has been running.
  const nextSales = next.sales || [];
  const toArchive = nextSales.filter((sale) => {
    const before = currentSales.get(sale.id);
    return before ? sale.cancelled === true && before.cancelled !== true : !archived.has(sale.id) || sale.cancelled === true;
  });
  const historyCancels = access.role !== "owner" && access.permissions.cancelSales
    ? (incoming.sales || []).filter((sale) => archived.has(sale.id) && sale.cancelled === true).map((sale) => sale.id)
    : [];
  // A cancellation is final: a copy sent back with the sale still active does not revive it.
  if (next.sales) next.sales = next.sales.map((sale) => currentSales.get(sale.id)?.cancelled === true && sale.cancelled !== true ? { ...sale, cancelled: true } : sale);
  const newReceipts = (next.sales || []).filter((sale) => !currentSales.has(sale.id) && !archived.has(sale.id));
  const receiptCancels = [...(next.sales || []).filter((sale) => sale.cancelled === true && currentSales.get(sale.id)?.cancelled !== true).map((sale) => sale.id), ...historyCancels];
  // A cancelled sale on credit leaves no debt, whoever cancels it: a cashier without the
  // credits right cannot send the closed credit, so the server closes it (AUDIT P1-3).
  if (Array.isArray(next.credits) && receiptCancels.length) next.credits = receiptCancels.reduce((credits, id) => closeSaleCredits(credits, id).credits, next.credits as Credit[]);
  const catalogRows = (await env.DB.prepare("SELECT count(*) AS n FROM product_qr_catalog WHERE owner_id = ? AND active = 1").bind(access.ownerId).first<{ n: number }>())?.n ?? 0;
  const catalog = catalogStatements(access.ownerId, current, next, newReceipts, receiptCancels, catalogRows);
  if (next.sales) next.sales = recentSales(next.sales);
  const payload = JSON.stringify(next);
  if (payload.length > MAX_PAYLOAD) return Response.json({ error: "Données trop volumineuses" }, { status: 413 });
  const pushId = request.headers.get("x-barafor-push");
  const pushStatements = pushId && PUSH_ID.test(pushId) ? [
    env.DB.prepare("INSERT OR IGNORE INTO sync_pushes(owner_id, push_id, applied_at) VALUES(?, ?, ?)").bind(access.ownerId, pushId, savedAt),
    env.DB.prepare("DELETE FROM sync_pushes WHERE owner_id = ? AND push_id NOT IN (SELECT push_id FROM sync_pushes WHERE owner_id = ? ORDER BY applied_at DESC LIMIT ?)").bind(access.ownerId, access.ownerId, KEEP_PUSHES),
  ] : [];
  await env.DB.batch([env.DB.prepare(
    "INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
  ).bind(access.ownerId, access.ownerEmail, payload, savedAt), ...archiveStatements(access.ownerId, toArchive, savedAt), ...archiveCancellationStatements(access.ownerId, historyCancels, savedAt), ...catalog, ...historicalDrafts, ...pushStatements]);
  await auditProductChanges(current, next, access, user, savedAt, stockMovedBySales(current, next, newReceipts, receiptCancels));
  if (access.memberId && JSON.stringify(current.products || []) !== JSON.stringify(next.products || [])) {
    for (const permissionKey of ["adjustStock", "manageCatalog", "manageQr"] as const) {
      for (const grantId of access.activeGrantIds[permissionKey] || []) {
        await appendAccessAudit({ ownerId: access.ownerId, memberId: access.memberId, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email, action: "temporary_privilege_used", permissionKey, grantId, after: { area: "products", savedAt }, reason: "Modification synchronisée du stock ou du catalogue" });
      }
    }
  }
  return Response.json({ ok: true, updatedAt: savedAt, stagedExpenseIds:expenses?.staged.map(row=>row.id) || [], ...(corrected.length ? { corrected } : {}) });
  });
}
