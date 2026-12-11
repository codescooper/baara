import { env } from "../../server/runtime.ts";
import type { ChatGPTUser } from "../chatgpt-auth";
import type { ShopRole } from "../types";

// Multi-boutiques (lot 1). A shop's id is what every table calls owner_id. The account's
// first shop keeps the account id; the other shops of the same owner are rows of `shops`.
// The active shop is chosen with the `baara-shop` cookie, and every request checks again
// that this account may open it (lib/shop-access.ts), so a forged cookie opens nothing.

export const ACTIVE_SHOP_COOKIE = "baara-shop";
export const MAX_SHOPS = 5;
const SHOP_ID = /^[A-Za-z0-9-]{8,64}$/;
const EMPTY_SNAPSHOT = JSON.stringify({ shop: null, products: [], expenses: [], sales: [], credits: [] });

const secure = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");
export const activeShopCookie = (shopId: string) =>
  `${ACTIVE_SHOP_COOKIE}=${shopId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000${secure()}`;

export const isShopId = (value: unknown): value is string => typeof value === "string" && SHOP_ID.test(value);

export type ShopEntry = { id: string; name: string; role: ShopRole | "owner"; primary: boolean };

/** Extra shops this account owns (not its first shop). */
export async function extraShopId(userId: string, shopId: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS present FROM shops WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL LIMIT 1")
    .bind(shopId, userId).first<{ present: number }>();
  return Boolean(row);
}

async function snapshotNames(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await env.DB.prepare("SELECT owner_id, json_extract(payload, '$.shop.name') AS name FROM user_snapshots WHERE owner_id IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(ids)).all<{ owner_id: string; name: string | null }>();
  return new Map(rows.results.filter((row) => typeof row.name === "string" && row.name).map((row) => [row.owner_id, row.name as string]));
}

/** Every shop this account may open: its own shops, then the shop it works in. */
export async function shopsFor(user: ChatGPTUser, ownsFirstShop: boolean): Promise<ShopEntry[]> {
  const extras = await env.DB.prepare("SELECT id, name FROM shops WHERE owner_user_id = ? AND archived_at IS NULL ORDER BY created_at ASC")
    .bind(user.userId).all<{ id: string; name: string }>();
  const memberships = await env.DB.prepare("SELECT shop_owner_id, role FROM shop_members WHERE user_id = ? AND status = 'active'")
    .bind(user.userId).all<{ shop_owner_id: string; role: ShopRole }>();
  const entries: ShopEntry[] = [];
  if (ownsFirstShop) entries.push({ id: user.userId, name: "Ma boutique", role: "owner", primary: true });
  for (const shop of extras.results) entries.push({ id: shop.id, name: shop.name, role: "owner", primary: false });
  const memberShopNames = memberships.results.length
    ? new Map((await env.DB.prepare("SELECT id, name FROM shops WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(memberships.results.map((member) => member.shop_owner_id))).all<{ id: string; name: string }>()).results.map((row) => [row.id, row.name]))
    : new Map<string, string>();
  for (const member of memberships.results) {
    if (!entries.some((entry) => entry.id === member.shop_owner_id)) entries.push({ id: member.shop_owner_id, name: memberShopNames.get(member.shop_owner_id) || "Boutique", role: member.role, primary: false });
  }
  const names = await snapshotNames(entries.map((entry) => entry.id));
  return entries.map((entry) => ({ ...entry, name: names.get(entry.id) || entry.name }));
}

export type CreateShopResult = { ok: true; shop: ShopEntry } | { ok: false; status: number; error: string };

/** Opens a new empty shop for this account; its first opening shows the usual setup. */
export async function createShop(user: ChatGPTUser, rawName: unknown): Promise<CreateShopResult> {
  const name = typeof rawName === "string" ? rawName.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 80) return { ok: false, status: 400, error: "Donnez à la boutique un nom de 2 à 80 caractères." };
  const count = await env.DB.prepare("SELECT count(*) AS n FROM shops WHERE owner_user_id = ? AND archived_at IS NULL").bind(user.userId).first<{ n: number }>();
  if ((count?.n ?? 0) + 1 >= MAX_SHOPS) return { ok: false, status: 409, error: `Un compte peut gérer ${MAX_SHOPS} boutiques au plus.` };
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO shops(id, owner_user_id, name, created_at) VALUES(?, ?, ?, ?)").bind(id, user.userId, name, now),
    env.DB.prepare("INSERT INTO user_snapshots(owner_id, owner_email, payload, updated_at) VALUES(?, ?, ?, ?)").bind(id, user.email, EMPTY_SNAPSHOT, now),
  ]);
  return { ok: true, shop: { id, name, role: "owner", primary: false } };
}
