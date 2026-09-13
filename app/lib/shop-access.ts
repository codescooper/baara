import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "../chatgpt-auth";
import type { ShopPermissions, ShopRole } from "../types";
import { isStaffRole, permissionsForRole } from "./permissions";

export type ShopAccess = {
  ownerId: string;
  ownerEmail: string;
  role: ShopRole;
  permissions: ShopPermissions;
  memberId?: string;
  activeGrantIds: Record<string, string[]>;
};

export async function getShopAccess(user: ChatGPTUser): Promise<ShopAccess> {
  const member = await env.DB.prepare(
    "SELECT m.id, m.shop_owner_id, m.role, m.permissions_json, u.email AS owner_email FROM shop_members m JOIN local_users u ON u.id = m.shop_owner_id WHERE m.user_id = ? AND m.status = 'active' LIMIT 1",
  ).bind(user.userId).first<{ id: string; shop_owner_id: string; role: string; permissions_json: string | null; owner_email: string }>();

  if (member && isStaffRole(member.role)) {
    const role = member.role as ShopRole;
    let overrides: unknown = {};
    try { overrides = member.permissions_json ? JSON.parse(member.permissions_json) : {}; } catch { overrides = {}; }
    const permissions = permissionsForRole(role, overrides);
    const grants = await env.DB.prepare("SELECT id, permission_key, effect FROM access_grants WHERE member_id = ? AND revoked_at IS NULL AND datetime(starts_at) <= CURRENT_TIMESTAMP AND datetime(ends_at) > CURRENT_TIMESTAMP ORDER BY created_at ASC").bind(member.id).all<{ id: string; permission_key: string; effect: string }>();
    const activeGrantIds: Record<string, string[]> = {};
    for (const grant of grants.results) {
      if (!(grant.permission_key in permissions)) continue;
      const key = grant.permission_key as keyof ShopPermissions;
      if (["viewSensitiveFinance", "manageTeam", "manageSubscription", "backupRestore"].includes(key)) continue;
      if (grant.effect === "allow" && !permissions[key]) {
        permissions[key] = true;
        activeGrantIds[key] = [...(activeGrantIds[key] || []), grant.id];
      }
    }
    for (const grant of grants.results) {
      if (grant.effect !== "deny" || !(grant.permission_key in permissions)) continue;
      const key = grant.permission_key as keyof ShopPermissions;
      if (["viewSensitiveFinance", "manageTeam", "manageSubscription", "backupRestore"].includes(key)) continue;
      permissions[key] = false;
      delete activeGrantIds[key];
    }
    return { ownerId: member.shop_owner_id, ownerEmail: member.owner_email, role, permissions, memberId: member.id, activeGrantIds };
  }

  return { ownerId: user.userId, ownerEmail: user.email, role: "owner", permissions: permissionsForRole("owner"), activeGrantIds: {} };
}
