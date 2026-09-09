import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const result = await env.DB.prepare("SELECT qr_id, scan_count, last_scanned_at FROM product_qr_catalog WHERE owner_id=? AND active=1").bind(user.userId).all();
  return Response.json({ stats: result.results }, { headers: { "Cache-Control": "private, no-store" } });
}
