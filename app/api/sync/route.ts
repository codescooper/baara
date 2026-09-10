import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";
import { getShopAccess } from "../../lib/shop-access";
import type { ShopPermissions, ShopRole } from "../../types";

const MAX_PAYLOAD = 750_000;
type Snapshot = {
  shop?: { name: string; currency: string };
  products?: Array<{ id: number; name: string; price: number; cost?: number; unit: string; qrId?: string }>;
  sales?: Array<{ id: string; qrToken?: string; total: number; method: string; createdAt?: string; cancelled?: boolean; items: Array<{ productId?: number; name: string; qty: number; price: number; cost?: number }> }>;
  expenses?: unknown[];
  credits?: unknown[];
  [key: string]: unknown;
};

const publicUser = (user: Awaited<ReturnType<typeof getChatGPTUser>> & {}, access: { role: ShopRole; permissions: ShopPermissions }) => ({
  email: user.email,
  name: user.displayName,
  provider: user.authProvider,
  isAdmin: isAdminUserId(user.userId),
  role: access.role,
  permissions: access.permissions,
});

function snapshotForRole(snapshot: Snapshot, role: ShopRole): Snapshot {
  const safe = {
    ...snapshot,
    products: snapshot.products?.map((product) => ({ ...product, cost: 0 })),
    sales: snapshot.sales?.map((sale) => ({ ...sale, items: sale.items.map((item) => ({ ...item, cost: undefined })) })),
  };
  if (role === "stock") return { shop: safe.shop, products: safe.products, sales: [], expenses: [], credits: [] };
  if (role === "cashier") return { ...safe, credits: [] };
  return safe;
}

function mergeStaffSnapshot(incoming: Snapshot, current: Snapshot, role: ShopRole): Snapshot {
  const currentProducts = new Map((current.products || []).map((product) => [product.id, product]));
  const currentSales = new Map((current.sales || []).map((sale) => [sale.id, sale]));
  const products = (incoming.products || []).map((product) => ({ ...product, cost: currentProducts.get(product.id)?.cost || 0 }));
  const sales = (incoming.sales || []).map((sale) => {
    const existingItems = new Map((currentSales.get(sale.id)?.items || []).map((item) => [item.productId, item]));
    return { ...sale, items: sale.items.map((item) => ({ ...item, cost: existingItems.get(item.productId)?.cost || 0 })) };
  });
  if (role === "stock") return { ...current, products };
  return {
    ...current,
    products,
    sales,
    expenses: incoming.expenses || current.expenses,
    credits: role === "manager" ? incoming.credits || current.credits : current.credits,
  };
}

async function syncQrCatalog(ownerId: string, body: Snapshot) {
  if (!body.shop || !Array.isArray(body.products)) return;
  const products = body.products.filter((product) =>
    Number.isInteger(product.id) && typeof product.name === "string" && typeof product.price === "number" &&
    typeof product.unit === "string" && typeof product.qrId === "string" && /^[0-9a-f-]{20,64}$/i.test(product.qrId),
  ).slice(0, 500);
  await env.DB.prepare("UPDATE product_qr_catalog SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ?").bind(ownerId).run();
  for (let offset = 0; offset < products.length; offset += 80) {
    await env.DB.batch(products.slice(offset, offset + 80).map((product) => env.DB.prepare(
      "INSERT INTO product_qr_catalog(qr_id, owner_id, product_id, product_name, shop_name, price, currency, unit, active, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP) ON CONFLICT(qr_id) DO UPDATE SET product_name=excluded.product_name, shop_name=excluded.shop_name, price=excluded.price, currency=excluded.currency, unit=excluded.unit, active=1, updated_at=CURRENT_TIMESTAMP WHERE product_qr_catalog.owner_id=excluded.owner_id",
    ).bind(product.qrId, ownerId, product.id, product.name.slice(0, 160), body.shop!.name.slice(0, 160), Math.max(0, Math.round(product.price)), body.shop!.currency.slice(0, 12), product.unit.slice(0, 40))));
  }
}

async function syncReceiptCatalog(ownerId: string, body: Snapshot) {
  if (!body.shop || !Array.isArray(body.sales)) return;
  const receipts = body.sales.filter((receipt) =>
    typeof receipt.id === "string" && typeof receipt.qrToken === "string" && /^[0-9a-f-]{36}$/i.test(receipt.qrToken) &&
    typeof receipt.total === "number" && typeof receipt.method === "string" && typeof receipt.createdAt === "string" && Array.isArray(receipt.items),
  ).slice(0, 1000);
  for (let offset = 0; offset < receipts.length; offset += 60) {
    await env.DB.batch(receipts.slice(offset, offset + 60).map((receipt) => env.DB.prepare(
      "INSERT INTO receipt_qr_catalog(qr_token, owner_id, receipt_id, shop_name, currency, total, payment_method, items_json, cancelled, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(qr_token) DO UPDATE SET shop_name=excluded.shop_name, currency=excluded.currency, total=excluded.total, payment_method=excluded.payment_method, items_json=excluded.items_json, cancelled=excluded.cancelled, updated_at=CURRENT_TIMESTAMP WHERE receipt_qr_catalog.owner_id=excluded.owner_id",
    ).bind(receipt.qrToken, ownerId, receipt.id.slice(0, 80), body.shop!.name.slice(0, 160), body.shop!.currency.slice(0, 12), Math.max(0, Math.round(receipt.total)), receipt.method.slice(0, 40), JSON.stringify(receipt.items.map(({ name, qty, price }) => ({ name: name.slice(0, 160), qty, price })).slice(0, 100)), receipt.cancelled ? 1 : 0, receipt.createdAt)));
  }
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  const row = await env.DB.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ payload: string; updated_at: string }>();
  const snapshot = row ? JSON.parse(row.payload) as Snapshot : null;
  return Response.json({
    user: publicUser(user, access),
    snapshot: snapshot && !access.permissions.viewSensitiveFinance ? snapshotForRole(snapshot, access.role) : snapshot,
    updatedAt: row?.updated_at || null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  let incoming: Snapshot;
  try { incoming = await request.json() as Snapshot; } catch { return Response.json({ error: "JSON invalide" }, { status: 400 }); }
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return Response.json({ error: "Données invalides" }, { status: 400 });
  const existing = await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ payload: string }>();
  const currentVersion = await env.DB.prepare("SELECT updated_at FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ updated_at: string }>();
  const expectedVersion = request.headers.get("x-barafor-version");
  if (expectedVersion && currentVersion && expectedVersion !== currentVersion.updated_at) {
    return Response.json({ error: "La boutique a été modifiée sur un autre appareil. Rechargez la page avant de reprendre." }, { status: 409 });
  }
  const current = existing ? JSON.parse(existing.payload) as Snapshot : {};
  const next = access.role === "owner" ? incoming : mergeStaffSnapshot(incoming, current, access.role);
  const payload = JSON.stringify(next);
  if (payload.length > MAX_PAYLOAD) return Response.json({ error: "Données trop volumineuses" }, { status: 413 });
  const savedAt = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
  ).bind(access.ownerId, access.ownerEmail, payload, savedAt).run();
  await syncQrCatalog(access.ownerId, next);
  await syncReceiptCatalog(access.ownerId, next);
  return Response.json({ ok: true, updatedAt: savedAt });
}
