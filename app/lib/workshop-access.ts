import { env } from "../../server/runtime.ts";
import type { WorkshopProduct } from "./workshop-models";
import type { ChatGPTUser } from "../chatgpt-auth";
import { isElectronicsWorkshop } from "./establishment-models";
import { getShopAccess, isShopAccessDenied } from "./shop-access";

export async function getWorkshopAccess(user: ChatGPTUser) {
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access) || access.role !== "owner") return null;
  const snapshot = await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?")
    .bind(access.ownerId).first<{payload:string}>();
  if (!snapshot) return null;
  const { shop, products } = JSON.parse(snapshot.payload);
  const stock:WorkshopProduct[] = Array.isArray(products) ? products.flatMap((p: WorkshopProduct | null) => p && Number.isSafeInteger(p.id) && typeof p.name === "string" && typeof p.stock === "number" && Number.isFinite(p.stock) ? [{id:p.id,name:p.name,stock:p.stock}] : []) : [];
  if (!isElectronicsWorkshop(shop?.activity)) return null;
  if (process.env.BAARA_BILLING_ENFORCED === "true") {
    const sub = await env.DB.prepare("SELECT status, current_period_end FROM subscriptions WHERE owner_id = ? LIMIT 1")
      .bind(access.ownerId).first<{status:string;current_period_end:string | null}>();
    if (sub?.status !== "active" || (sub.current_period_end && Date.parse(sub.current_period_end) <= Date.now())) return null;
  }
  return { owner:access.ownerId, actor:user.displayName, stock, shopName:typeof shop.name === "string" ? shop.name : "Atelier",
    currency:typeof shop.currency === "string" ? shop.currency : "FCFA" };
}
