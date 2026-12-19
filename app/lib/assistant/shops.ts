import { env } from "../../../server/runtime.ts";
import type { ChatGPTUser } from "../../chatgpt-auth";
import { ownsFirstShop } from "../shop-access";
import { shopsFor, type ShopEntry } from "../shops";

/** Shops this account may connect an assistant to: the ones it can open in the app. */
export async function connectableShops(user: ChatGPTUser): Promise<ShopEntry[]> {
  const member = await env.DB.prepare("SELECT 1 AS present FROM shop_members WHERE user_id = ? AND status = 'active' LIMIT 1").bind(user.userId).first<{ present: number }>();
  return shopsFor(user, !member || await ownsFirstShop(user.userId));
}
