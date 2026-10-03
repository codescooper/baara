import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { isSameOrigin } from "../../../lib/local-auth";
import { getShopAccess, isShopAccessDenied } from "../../../lib/shop-access";

// Deliberate, audited path for a member whose shop access was suspended: they open their
// OWN shop instead of receiving an implicit owner role on somebody else's shop (AUDIT S2).
const EMPTY_SNAPSHOT = JSON.stringify({ shop: null, products: [], expenses: [], sales: [], credits: [] });

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });

  const access = await getShopAccess(user);
  if (!isShopAccessDenied(access)) {
    return Response.json({ ok: true, alreadyOwned: true, ownerId: access.ownerId }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const existing = await env.DB.prepare(
    "SELECT 1 AS present FROM user_snapshots WHERE owner_id = ? LIMIT 1",
  ).bind(user.userId).first<{ present: number }>();

  if (!existing) {
    const savedAt = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(owner_id) DO NOTHING",
    ).bind(user.userId, user.email, EMPTY_SNAPSHOT, savedAt).run();
  }

  return Response.json(
    { ok: true, ownerId: user.userId, created: !existing },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}

