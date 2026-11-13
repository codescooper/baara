import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { appendAccessAudit } from "../../../lib/access-audit";
import { isSameOrigin } from "../../../lib/local-auth";
import { createResetCode, hashResetCode } from "../../../lib/password-resets";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../../lib/shop-access";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageTeam) return Response.json({ error: "Seul le propriétaire peut préparer cet accès." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });

  let body: { memberId?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const memberId = typeof body.memberId === "string" ? body.memberId : "";
  const member = await env.DB.prepare("SELECT m.user_id, m.status, u.name, u.email FROM shop_members m JOIN local_users u ON u.id = m.user_id WHERE m.id = ? AND m.shop_owner_id = ? LIMIT 1").bind(memberId, access.ownerId).first<{ user_id: string; status: string; name: string; email: string }>();
  if (!member) return Response.json({ error: "Membre introuvable." }, { status: 404 });
  if (member.status !== "active") return Response.json({ error: "Réactivez d’abord ce compte." }, { status: 409 });

  const code = createResetCode();
  await env.DB.batch([
    env.DB.prepare("UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE email = ? AND used_at IS NULL").bind(member.email),
    env.DB.prepare("INSERT INTO password_reset_codes(code_hash, email, created_by, expires_at, created_at) VALUES(?, ?, ?, datetime('now', '+48 hours'), CURRENT_TIMESTAMP)").bind(await hashResetCode(code), member.email, user.userId),
  ]);
  await appendAccessAudit({ ownerId: access.ownerId, memberId, subjectUserId: member.user_id, actorUserId: user.userId, actorEmail: user.email, action: "member_access_link_created", reason: "Nouveau lien de connexion préparé", metadata: { expiresInHours: 48 } });
  return Response.json({ activation: { name: member.name, email: member.email, code, expiresInHours: 48 } }, { status: 201 });
}
