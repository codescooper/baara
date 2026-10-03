import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageQr) return Response.json({ error: "Accès refusé" }, { status: 403 });
  const result = await env.DB.prepare("SELECT qr_id, scan_count, last_scanned_at FROM product_qr_catalog WHERE owner_id=? AND active=1").bind(access.ownerId).all();
  return Response.json({ stats: result.results }, { headers: { "Cache-Control": "private, no-store" } });
}
