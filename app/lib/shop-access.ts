import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "../chatgpt-auth";
import type { ShopPermissions, ShopRole } from "../types";

export type ShopAccess = {
  ownerId: string;
  ownerEmail: string;
  role: ShopRole;
  permissions: ShopPermissions;
};

const permissionsByRole: Record<ShopRole, ShopPermissions> = {
  owner: { viewSensitiveFinance: true, viewDailyBalance: true, manageTeam: true, sell: true, manageStock: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: true, manageSubscription: true, backupRestore: true },
  manager: { viewSensitiveFinance: false, viewDailyBalance: true, manageTeam: false, sell: true, manageStock: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: false, manageSubscription: false, backupRestore: false },
  cashier: { viewSensitiveFinance: false, viewDailyBalance: true, manageTeam: false, sell: true, manageStock: true, manageExpenses: true, manageCredits: false, closeDay: true, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
  stock: { viewSensitiveFinance: false, viewDailyBalance: false, manageTeam: false, sell: false, manageStock: true, manageExpenses: false, manageCredits: false, closeDay: false, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
};

export const permissionsForRole = (role: ShopRole) => permissionsByRole[role];

export async function getShopAccess(user: ChatGPTUser): Promise<ShopAccess> {
  const member = await env.DB.prepare(
    "SELECT m.shop_owner_id, m.role, u.email AS owner_email FROM shop_members m JOIN local_users u ON u.id = m.shop_owner_id WHERE m.user_id = ? AND m.status = 'active' LIMIT 1",
  ).bind(user.userId).first<{ shop_owner_id: string; role: string; owner_email: string }>();

  if (member && ["manager", "cashier", "stock"].includes(member.role)) {
    const role = member.role as ShopRole;
    return { ownerId: member.shop_owner_id, ownerEmail: member.owner_email, role, permissions: permissionsForRole(role) };
  }

  return { ownerId: user.userId, ownerEmail: user.email, role: "owner", permissions: permissionsForRole("owner") };
}
