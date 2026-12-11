import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { hashPassword, isSameOrigin, normalizeEmail, randomHex } from "../../lib/local-auth";
import { createResetCode, hashResetCode } from "../../lib/password-resets";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { isStaffRole, permissionsForRole, sanitizePermissionOverrides } from "../../lib/permissions";
import { appendAccessAudit } from "../../lib/access-audit";

async function requireOwner() {
  const user = await getChatGPTUser();
  if (!user) return { error: Response.json({ error: "Authentification requise" }, { status: 401 }) };
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return { error: shopAccessDeniedResponse(access) };
  if (!access.permissions.manageTeam) return { error: Response.json({ error: "Seul le propriétaire peut gérer l’équipe." }, { status: 403 }) };
  return { user, access };
}

export async function GET() {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  const result = await env.DB.prepare(
    "SELECT m.id, m.role, m.status, m.permissions_json, m.created_at, u.name, u.email FROM shop_members m JOIN local_users u ON u.id = m.user_id WHERE m.shop_owner_id = ? ORDER BY m.created_at DESC",
  ).bind(context.access.ownerId).all();
  const members = result.results.map((row) => {
    const member = row as Record<string, unknown>;
    let customPermissions: unknown = {};
    try { customPermissions = member.permissions_json ? JSON.parse(String(member.permissions_json)) : {}; } catch { customPermissions = {}; }
    const role = isStaffRole(member.role) ? member.role : "cashier";
    return { ...member, permissions_json: undefined, customPermissions: sanitizePermissionOverrides(customPermissions), effectivePermissions: permissionsForRole(role, customPermissions) };
  });
  return Response.json({ members }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });

  let body: { name?: unknown; email?: unknown; role?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const role = typeof body.role === "string" ? body.role : "cashier";
  if (name.length < 2 || name.length > 80) return Response.json({ error: "Indiquez le nom de la personne." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) return Response.json({ error: "Adresse e-mail invalide." }, { status: 400 });
  if (!isStaffRole(role)) return Response.json({ error: "Profil invalide." }, { status: 400 });

  const existing = await env.DB.prepare("SELECT id, name FROM local_users WHERE email = ? LIMIT 1").bind(email).first<{ id: string; name: string }>();
  if (existing) {
    // Multi-boutiques (lot 2): someone already on the team of ANOTHER shop of this same
    // owner joins this shop with their existing account (no new password, no code). Any
    // other existing account stays refused: an owner cannot pull in a stranger's account.
    const here = await env.DB.prepare("SELECT 1 AS present FROM shop_members WHERE shop_owner_id = ? AND user_id = ? LIMIT 1").bind(context.access.ownerId, existing.id).first();
    if (here) return Response.json({ error: "Cette personne fait déjà partie de l’équipe de cette boutique." }, { status: 409 });
    const colleague = await env.DB.prepare("SELECT 1 AS present FROM shop_members WHERE user_id = ? AND (shop_owner_id = ? OR shop_owner_id IN (SELECT id FROM shops WHERE owner_user_id = ?)) LIMIT 1")
      .bind(existing.id, context.user.userId, context.user.userId).first();
    if (!colleague || existing.id === context.user.userId) return Response.json({ error: "Cet e-mail possède déjà un compte BARAFOR." }, { status: 409 });
    const memberId = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, created_by, created_at, updated_at) VALUES(?, ?, ?, ?, 'active', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(memberId, context.access.ownerId, existing.id, role, context.user.userId).run();
    await appendAccessAudit({ ownerId: context.access.ownerId, memberId, subjectUserId: existing.id, actorUserId: context.user.userId, actorEmail: context.user.email, action: "member_created", after: { name: existing.name, email, role, status: "active", existingAccount: true }, reason: "Ajout à l’équipe (déjà dans une autre boutique)" });
    return Response.json({ ok: true, member: { id: memberId, name: existing.name, email, role, status: "active" }, existingAccount: true }, { status: 201 });
  }

  const userId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const salt = randomHex(16);
  const passwordHash = await hashPassword(randomHex(32), salt);
  const activationCode = createResetCode();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(userId, name, email, passwordHash, salt),
    env.DB.prepare("INSERT INTO shop_members(id, shop_owner_id, user_id, role, status, created_by, created_at, updated_at) VALUES(?, ?, ?, ?, 'active', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(memberId, context.access.ownerId, userId, role, context.user.userId),
    env.DB.prepare("INSERT INTO password_reset_codes(code_hash, email, created_by, expires_at, created_at) VALUES(?, ?, ?, datetime('now', '+48 hours'), CURRENT_TIMESTAMP)").bind(await hashResetCode(activationCode), email, context.user.userId),
  ]);
  await appendAccessAudit({ ownerId: context.access.ownerId, memberId, subjectUserId: userId, actorUserId: context.user.userId, actorEmail: context.user.email, action: "member_created", after: { name, email, role, status: "active" }, reason: "Ajout à l’équipe" });
  return Response.json({ ok: true, member: { id: memberId, name, email, role, status: "active" }, activation: { code: activationCode, email, expiresInHours: 48 } }, { status: 201 });
}

export async function PATCH(request: Request) {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { id?: unknown; role?: unknown; status?: unknown; permissions?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  const role = typeof body.role === "string" ? body.role : null;
  const status = body.status === "active" || body.status === "suspended" ? body.status : null;
  const hasPermissions = Object.prototype.hasOwnProperty.call(body, "permissions");
  if (!id || (role && !isStaffRole(role)) || (!role && !status && !hasPermissions)) return Response.json({ error: "Modification invalide." }, { status: 400 });
  const row = await env.DB.prepare("SELECT user_id, role, status, permissions_json FROM shop_members WHERE id = ? AND shop_owner_id = ? LIMIT 1").bind(id, context.access.ownerId).first<{ user_id: string; role: string; status: string; permissions_json: string | null }>();
  if (!row) return Response.json({ error: "Membre introuvable." }, { status: 404 });
  const nextRole = role || row.role;
  const nextStatus = status || row.status;
  const nextPermissions = hasPermissions ? JSON.stringify(sanitizePermissionOverrides(body.permissions)) : role ? null : row.permissions_json;
  await env.DB.prepare("UPDATE shop_members SET role = ?, status = ?, permissions_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND shop_owner_id = ?").bind(nextRole, nextStatus, nextPermissions, id, context.access.ownerId).run();
  if (status === "suspended") await env.DB.prepare("DELETE FROM local_sessions WHERE user_id = ?").bind(row.user_id).run();
  let previousPermissions: unknown = {};
  try { previousPermissions = row.permissions_json ? JSON.parse(row.permissions_json) : {}; } catch { previousPermissions = {}; }
  await appendAccessAudit({ ownerId: context.access.ownerId, memberId: id, subjectUserId: row.user_id, actorUserId: context.user.userId, actorEmail: context.user.email, action: status ? (status === "suspended" ? "member_suspended" : "member_reactivated") : role ? "role_changed" : "permanent_permissions_changed", before: { role: row.role, status: row.status, permissions: previousPermissions }, after: { role: nextRole, status: nextStatus, permissions: nextPermissions ? JSON.parse(nextPermissions) : {} }, reason: status ? "Changement d’accès" : role ? "Changement de profil" : "Réglage permanent des droits" });
  return Response.json({ ok: true });
}
