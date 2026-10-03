import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin, randomHex } from "../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";

const publicOrigin = (request: Request) => (process.env.BAARA_PUBLIC_ORIGIN || new URL(request.url).origin).replace(/\/$/, "");

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageShare) return Response.json({ error: "Seul le propriétaire peut gérer ce partage." }, { status: 403 });
  const row = await env.DB.prepare("SELECT token, enabled, updated_at FROM shop_share_links WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<{ token: string; enabled: number; updated_at: string }>();
  return Response.json({ enabled: Boolean(row?.enabled), url: row?.enabled ? `${publicOrigin(request)}/partage/${row.token}` : null, updatedAt: row?.updated_at || null }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageShare) return Response.json({ error: "Seul le propriétaire peut gérer ce partage." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let regenerate = false;
  try { const body = await request.json() as { regenerate?: unknown }; regenerate = body.regenerate === true; } catch { /* empty body is accepted */ }
  const existing = await env.DB.prepare("SELECT token, enabled FROM shop_share_links WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<{ token: string; enabled: number }>();
  const token = regenerate || !existing ? randomHex(32) : existing.token;
  await env.DB.prepare("INSERT INTO shop_share_links(owner_id, token, enabled, created_at, updated_at) VALUES(?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT(owner_id) DO UPDATE SET token=excluded.token, enabled=1, updated_at=CURRENT_TIMESTAMP").bind(access.ownerId, token).run();
  return Response.json({ enabled: true, url: `${publicOrigin(request)}/partage/${token}` });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageShare) return Response.json({ error: "Seul le propriétaire peut gérer ce partage." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  await env.DB.prepare("UPDATE shop_share_links SET enabled=0, updated_at=CURRENT_TIMESTAMP WHERE owner_id=?").bind(access.ownerId).run();
  return Response.json({ ok: true });
}
