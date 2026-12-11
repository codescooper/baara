import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, ownsFirstShop } from "../../lib/shop-access";
import { activeShopCookie, createShop, isShopId, MAX_SHOPS, shopsFor } from "../../lib/shops";
import type { ChatGPTUser } from "../../chatgpt-auth";

// Multi-boutiques (lot 1): list the shops this account may open, open a new one, and
// pick the active one. The choice is only a cookie: every other route checks the access
// again through getShopAccess.

const privateJson = (body: unknown, init: ResponseInit = {}) =>
  Response.json(body, { ...init, headers: { "Cache-Control": "private, no-store", ...(init.headers || {}) } });

async function listFor(user: ChatGPTUser) {
  const member = await env.DB.prepare("SELECT 1 AS present FROM shop_members WHERE user_id = ? AND status = 'active' LIMIT 1").bind(user.userId).first<{ present: number }>();
  // A fresh account with no membership is on its first shop even before its first save.
  return shopsFor(user, !member || await ownsFirstShop(user.userId));
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  const shops = await listFor(user);
  return privateJson({ shops, activeId: isShopAccessDenied(access) ? null : access.ownerId, maxShops: MAX_SHOPS });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return privateJson({ error: "Requête refusée" }, { status: 403 });
  let body: { name?: unknown };
  try { body = await request.json(); } catch { return privateJson({ error: "Données invalides" }, { status: 400 }); }
  const created = await createShop(user, body.name);
  if (!created.ok) return privateJson({ error: created.error }, { status: created.status });
  return privateJson({ ok: true, shop: created.shop }, { status: 201, headers: { "Set-Cookie": activeShopCookie(created.shop.id) } });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return privateJson({ error: "Requête refusée" }, { status: 403 });
  let body: { shopId?: unknown };
  try { body = await request.json(); } catch { return privateJson({ error: "Données invalides" }, { status: 400 }); }
  if (!isShopId(body.shopId)) return privateJson({ error: "Boutique inconnue" }, { status: 400 });
  const shop = (await listFor(user)).find((entry) => entry.id === body.shopId);
  if (!shop) return privateJson({ error: "Cette boutique n’est pas accessible avec ce compte." }, { status: 403 });
  return privateJson({ ok: true, shop }, { headers: { "Set-Cookie": activeShopCookie(shop.id) } });
}

export const dynamic = "force-dynamic";
