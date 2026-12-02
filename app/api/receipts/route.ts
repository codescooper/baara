import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";

type ReceiptPayload = {
  receipt?: { id?: string; qrToken?: string; total?: number; method?: string; createdAt?: string; cancelled?: boolean; items?: Array<{ name?: string; qty?: number; price?: number }> };
  shop?: { name?: string; currency?: string };
};

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (request.headers.get("x-barafor-shop") !== access.ownerId) return Response.json({ error: "La boutique active a changé. Rechargez la page.", code: "shop_scope_changed" }, { status: 412 });
  if (!access.permissions.sell) return Response.json({ error: "Ce profil ne peut pas enregistrer de vente." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: ReceiptPayload;
  try { body = await request.json() as ReceiptPayload; }
  catch { return Response.json({ error: "Données du reçu illisibles" }, { status: 400 }); }
  const receipt = body.receipt;
  const shop = body.shop;
  if (!receipt || !shop || typeof receipt.id !== "string" || typeof receipt.qrToken !== "string" || !/^[0-9a-f-]{36}$/i.test(receipt.qrToken) || typeof receipt.total !== "number" || typeof receipt.method !== "string" || typeof receipt.createdAt !== "string" || !Array.isArray(receipt.items) || typeof shop.name !== "string" || typeof shop.currency !== "string") {
    return Response.json({ error: "Données du reçu invalides" }, { status: 400 });
  }
  const items = receipt.items.filter((item) => typeof item.name === "string" && typeof item.qty === "number" && typeof item.price === "number").slice(0, 100).map((item) => ({ name: item.name!.slice(0, 160), qty: Math.max(0, item.qty!), price: Math.max(0, Math.round(item.price!)) }));
  if (!items.length) return Response.json({ error: "Le reçu est vide" }, { status: 400 });
  // Publishing a new receipt is a sale; rewriting an existing one (total, items or
  // cancellation) is reserved to profiles allowed to cancel sales.
  const onConflict = access.permissions.cancelSales
    ? "DO UPDATE SET shop_name=excluded.shop_name, currency=excluded.currency, total=excluded.total, payment_method=excluded.payment_method, items_json=excluded.items_json, cancelled=excluded.cancelled, updated_at=CURRENT_TIMESTAMP WHERE receipt_qr_catalog.owner_id=excluded.owner_id"
    : "DO NOTHING";
  await env.DB.prepare(
    `INSERT INTO receipt_qr_catalog(qr_token, owner_id, receipt_id, shop_name, currency, total, payment_method, items_json, cancelled, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(qr_token) ${onConflict}`,
  ).bind(receipt.qrToken, access.ownerId, receipt.id.slice(0, 80), shop.name.slice(0, 160), shop.currency.slice(0, 12), Math.max(0, Math.round(receipt.total)), receipt.method.slice(0, 40), JSON.stringify(items), receipt.cancelled ? 1 : 0, receipt.createdAt).run();
  return Response.json({ ok: true, receiptUrl: `/recu/${receipt.qrToken}` });
}
