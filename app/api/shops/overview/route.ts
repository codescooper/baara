import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { ownsFirstShop } from "../../../lib/shop-access";
import { shopsOverview } from "../../../lib/shop-overview";
import { shopsFor } from "../../../lib/shops";

// Multi-boutiques (lot 3): the owner's shops side by side. Only the shops this account
// OWNS are read; a shop where it only works as staff never shows here.
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const member = await env.DB.prepare("SELECT 1 AS present FROM shop_members WHERE user_id = ? AND status = 'active' LIMIT 1").bind(user.userId).first<{ present: number }>();
  const owned = (await shopsFor(user, !member || await ownsFirstShop(user.userId))).filter((shop) => shop.role === "owner");
  return Response.json({ shops: await shopsOverview(owned) }, { headers: { "Cache-Control": "private, no-store" } });
}

export const dynamic = "force-dynamic";
