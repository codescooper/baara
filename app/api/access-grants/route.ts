import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { appendAccessAudit } from "../../lib/access-audit";
import { isSameOrigin } from "../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { customizablePermissions } from "../../lib/permissions";

async function requireOwner() {
  const user = await getChatGPTUser();
  if (!user) return { error: Response.json({ error: "Authentification requise" }, { status: 401 }) };
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return { error: shopAccessDeniedResponse(access) };
  if (!access.permissions.manageTeam) return { error: Response.json({ error: "Accès réservé au propriétaire." }, { status: 403 }) };
  return { user, access };
}

export async function GET() {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  const [grants, audit] = await env.DB.batch([
    env.DB.prepare("SELECT g.id, g.member_id, g.permission_key, g.effect, g.starts_at, g.ends_at, g.reason, g.revoked_at, g.created_at, u.name AS member_name, u.email AS member_email FROM access_grants g JOIN shop_members m ON m.id = g.member_id JOIN local_users u ON u.id = m.user_id WHERE g.owner_id = ? ORDER BY g.created_at DESC LIMIT 200").bind(context.access.ownerId),
    env.DB.prepare("SELECT a.id, a.member_id, a.action, a.permission_key, a.grant_id, a.before_json, a.after_json, a.reason, a.actor_email, a.event_hash, a.created_at, u.name AS member_name, u.email AS member_email FROM access_audit_events a LEFT JOIN shop_members m ON m.id = a.member_id LEFT JOIN local_users u ON u.id = m.user_id WHERE a.owner_id = ? AND a.action IN ('member_created','member_access_link_created','member_suspended','member_reactivated','role_changed','permanent_permissions_changed','temporary_permission_granted','temporary_permission_denied','temporary_permission_revoked','temporary_privilege_used') ORDER BY a.created_at DESC LIMIT 250").bind(context.access.ownerId),
  ]);
  return Response.json({ grants: grants.results, audit: audit.results }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { memberId?: unknown; permissionKey?: unknown; effect?: unknown; startsAt?: unknown; endsAt?: unknown; reason?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const memberId = typeof body.memberId === "string" ? body.memberId : "";
  const permissionKey = typeof body.permissionKey === "string" && (customizablePermissions as readonly string[]).includes(body.permissionKey) ? body.permissionKey : "";
  const effect = body.effect === "deny" ? "deny" : body.effect === "allow" ? "allow" : "";
  const startsAt = typeof body.startsAt === "string" ? new Date(body.startsAt) : new Date();
  const endsAt = typeof body.endsAt === "string" ? new Date(body.endsAt) : new Date(0);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (!memberId || !permissionKey || !effect || !reason || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 366 * 86400000)
    return Response.json({ error: "Vérifiez la personne, le droit, le motif et la période." }, { status: 400 });
  const member = await env.DB.prepare("SELECT m.user_id, m.role, u.email FROM shop_members m JOIN local_users u ON u.id = m.user_id WHERE m.id = ? AND m.shop_owner_id = ? LIMIT 1").bind(memberId, context.access.ownerId).first<{ user_id: string; role: string; email: string }>();
  if (!member) return Response.json({ error: "Membre introuvable." }, { status: 404 });
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO access_grants(id, owner_id, member_id, permission_key, effect, starts_at, ends_at, reason, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(id, context.access.ownerId, memberId, permissionKey, effect, startsAt.toISOString(), endsAt.toISOString(), reason, context.user.userId).run();
  await appendAccessAudit({ ownerId: context.access.ownerId, memberId, subjectUserId: member.user_id, actorUserId: context.user.userId, actorEmail: context.user.email, action: effect === "allow" ? "temporary_permission_granted" : "temporary_permission_denied", permissionKey, grantId: id, after: { effect, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() }, reason });
  return Response.json({ ok: true, id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const context = await requireOwner();
  if ("error" in context) return context.error;
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { id?: unknown; reason?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "Révocation manuelle";
  const grant = await env.DB.prepare("SELECT g.member_id, g.permission_key, g.effect, m.user_id FROM access_grants g JOIN shop_members m ON m.id = g.member_id WHERE g.id = ? AND g.owner_id = ? AND g.revoked_at IS NULL LIMIT 1").bind(id, context.access.ownerId).first<{ member_id: string; permission_key: string; effect: string; user_id: string }>();
  if (!grant) return Response.json({ error: "Autorisation introuvable ou déjà terminée." }, { status: 404 });
  await env.DB.prepare("UPDATE access_grants SET revoked_at = CURRENT_TIMESTAMP, revoked_by = ? WHERE id = ? AND owner_id = ? AND revoked_at IS NULL").bind(context.user.userId, id, context.access.ownerId).run();
  await appendAccessAudit({ ownerId: context.access.ownerId, memberId: grant.member_id, subjectUserId: grant.user_id, actorUserId: context.user.userId, actorEmail: context.user.email, action: "temporary_permission_revoked", permissionKey: grant.permission_key, grantId: id, before: { effect: grant.effect }, reason });
  return Response.json({ ok: true });
}
