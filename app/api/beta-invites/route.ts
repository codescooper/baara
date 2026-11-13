import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";
import { createInviteCode, hashInviteCode } from "../../lib/beta-invites";
import { isSameOrigin, normalizeEmail } from "../../lib/local-auth";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user || !isAdminUserId(user.userId))
    return Response.json({ error: "Accès réservé" }, { status: 403 });

  const result = await env.DB.prepare(
    "SELECT code_hash, email, used_by, expires_at, created_at, used_at FROM beta_invites ORDER BY created_at DESC LIMIT 100",
  ).all();
  return Response.json({ invites: result.results }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user || !isAdminUserId(user.userId))
    return Response.json({ error: "Accès réservé" }, { status: 403 });
  if (!isSameOrigin(request))
    return Response.json({ error: "Requête refusée" }, { status: 403 });

  let body: { email?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160)
    return Response.json({ error: "Adresse e-mail invalide" }, { status: 400 });

  const code = createInviteCode();
  const codeHash = await hashInviteCode(code);
  await env.DB.prepare(
    "INSERT INTO beta_invites(code_hash, email, created_by, expires_at, created_at) VALUES(?, ?, ?, datetime('now', '+14 days'), CURRENT_TIMESTAMP)",
  ).bind(codeHash, email, user.userId).run();

  return Response.json({ code, email, expiresInDays: 14 }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user || !isAdminUserId(user.userId))
    return Response.json({ error: "Accès réservé" }, { status: 403 });
  if (!isSameOrigin(request))
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { codeHash?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  if (typeof body.codeHash !== "string")
    return Response.json({ error: "Invitation invalide" }, { status: 400 });
  await env.DB.prepare("DELETE FROM beta_invites WHERE code_hash = ? AND used_by IS NULL").bind(body.codeHash).run();
  return Response.json({ ok: true });
}
