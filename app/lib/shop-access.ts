import { cookies } from "next/headers";
import { env } from "../../server/runtime.ts";
import type { ChatGPTUser } from "../chatgpt-auth";
import type { ShopPermissions, ShopRole } from "../types";
import { isStaffRole, permissionsForRole } from "./permissions";
import { ACTIVE_SHOP_COOKIE, extraShopId, isShopId } from "./shops";
import { actingIdentity } from "./assistant/acting-identity";

export type ShopAccess = {
  ownerId: string;
  ownerEmail: string;
  role: ShopRole;
  permissions: ShopPermissions;
  memberId?: string;
  activeGrantIds: Record<string, string[]>;
};

// A suspended member must never reach the shop that suspended them (AUDIT S2). The old
// fallback handed them a phantom owner space, which made the suspension cosmetic. The
// refusal is now explicit so every route can answer 403 with a readable reason, while:
// - a member who owns an independent shop keeps access to their OWN space;
// - anyone else, including a suspended member, can open their own shop deliberately
//   through POST /api/shop/create (no implicit owner role is granted on the way).
export type ShopAccessDenied = {
  denied: true;
  code: "member_suspended" | "shop_unavailable";
  message: string;
};

export type ShopAccessResult = ShopAccess | ShopAccessDenied;

export const isShopAccessDenied = (value: ShopAccessResult): value is ShopAccessDenied =>
  "denied" in value;

export const suspendedAccessMessage =
  "Votre accès à cette boutique a été suspendu par son propriétaire. Vos données restent intactes : vous pouvez ouvrir votre propre boutique indépendante depuis cet écran.";

export const shopAccessDeniedResponse = (denied: ShopAccessDenied) =>
  Response.json(
    { error: denied.message, code: denied.code },
    { status: 403, headers: { "Cache-Control": "private, no-store" } },
  );

const ownsIndependentShop = async (userId: string) => {
  const ownSnapshot = await env.DB.prepare(
    "SELECT 1 AS present FROM user_snapshots WHERE owner_id = ? LIMIT 1",
  ).bind(userId).first<{ present: number }>();
  if (ownSnapshot) return true;
  const ownTeam = await env.DB.prepare(
    "SELECT 1 AS present FROM shop_members WHERE shop_owner_id = ? LIMIT 1",
  ).bind(userId).first<{ present: number }>();
  return Boolean(ownTeam);
};

const ownerAccess = (ownerId: string, ownerEmail: string): ShopAccess =>
  ({ ownerId, ownerEmail, role: "owner", permissions: permissionsForRole("owner"), activeGrantIds: {} });

async function requestedShop(): Promise<string | null> {
  // An assistant is tied to the shop chosen when it was authorized, never to a cookie.
  const acting = actingIdentity();
  if (acting) return acting.shopId;
  try {
    const value = (await cookies()).get(ACTIVE_SHOP_COOKIE)?.value;
    return isShopId(value) ? value : null;
  } catch { return null; }
}

/** Whether this account owns its first shop (the one carrying the account id). */
export const ownsFirstShop = (userId: string) => ownsIndependentShop(userId);

export async function getShopAccess(user: ChatGPTUser): Promise<ShopAccessResult> {
  const access = await resolveShopAccess(user);
  // An assistant only ever works in the shop it was authorized for: if the account can no
  // longer open that shop (left the team, shop archived), it gets nothing instead of
  // silently landing in another shop of the same account.
  const acting = actingIdentity();
  if (acting && !isShopAccessDenied(access) && access.ownerId !== acting.shopId) {
    return { denied: true, code: "shop_unavailable", message: "Ce compte n’a plus accès à la boutique reliée à cet assistant." };
  }
  return access;
}

async function resolveShopAccess(user: ChatGPTUser): Promise<ShopAccessResult> {
  // Multi-boutiques: the shop picked with the cookie wins when this account owns it.
  // Anything else (a shop of someone else, an archived one, a forged value) is ignored
  // and the account lands on its usual shop.
  const requested = await requestedShop();
  if (requested && requested !== user.userId && await extraShopId(user.userId, requested)) return ownerAccess(requested, user.email);
  if (requested === user.userId && await ownsIndependentShop(user.userId)) return ownerAccess(user.userId, user.email);

  // A shop that is not the account's first one has no user row: its owner's e-mail comes
  // from the shops table.
  const member = await env.DB.prepare(
    "SELECT m.id, m.shop_owner_id, m.role, m.permissions_json, COALESCE(u.email, o.email) AS owner_email FROM shop_members m LEFT JOIN local_users u ON u.id = m.shop_owner_id LEFT JOIN shops s ON s.id = m.shop_owner_id AND s.archived_at IS NULL LEFT JOIN local_users o ON o.id = s.owner_user_id WHERE m.user_id = ? AND m.status = 'active' AND COALESCE(u.email, o.email) IS NOT NULL ORDER BY CASE WHEN m.shop_owner_id = ? THEN 0 ELSE 1 END LIMIT 1",
  ).bind(user.userId, requested || "").first<{ id: string; shop_owner_id: string; role: string; permissions_json: string | null; owner_email: string }>();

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

  // No active membership: refuse only when a suspension exists AND the account has no
  // independent shop of its own. A fresh account with no membership keeps its own space
  // (first-run onboarding), so registration and standalone use are untouched.
  const suspended = await env.DB.prepare(
    "SELECT 1 AS present FROM shop_members WHERE user_id = ? AND status = 'suspended' LIMIT 1",
  ).bind(user.userId).first<{ present: number }>();
  if (suspended && !(await ownsIndependentShop(user.userId))) {
    return { denied: true, code: "member_suspended", message: suspendedAccessMessage };
  }

  return ownerAccess(user.userId, user.email);
}
