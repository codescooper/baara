import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "../chatgpt-auth";
import type { ShopPermissions, ShopRole } from "../types";
import { isStaffRole, permissionsForRole } from "./permissions";

export type ShopAccess = {
  ownerId: string;
  ownerEmail: string;
  role: ShopRole;
  permissions: ShopPermissions;
};

export async function getShopAccess(user: ChatGPTUser): Promise<ShopAccess> {
  const member = await env.DB.prepare(
    "SELECT m.shop_owner_id, m.role, m.permissions_json, u.email AS owner_email FROM shop_members m JOIN local_users u ON u.id = m.shop_owner_id WHERE m.user_id = ? AND m.status = 'active' LIMIT 1",
  ).bind(user.userId).first<{ shop_owner_id: string; role: string; permissions_json: string | null; owner_email: string }>();

  if (member && isStaffRole(member.role)) {
    const role = member.role as ShopRole;
    let overrides: unknown = {};
    try { overrides = member.permissions_json ? JSON.parse(member.permissions_json) : {}; } catch { overrides = {}; }
    return { ownerId: member.shop_owner_id, ownerEmail: member.owner_email, role, permissions: permissionsForRole(role, overrides) };
  }

  return { ownerId: user.userId, ownerEmail: user.email, role: "owner", permissions: permissionsForRole("owner") };
}
