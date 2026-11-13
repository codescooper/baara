import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";
import { isSameOrigin, normalizeEmail } from "../../lib/local-auth";
import { createResetCode, hashResetCode } from "../../lib/password-resets";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user || !isAdminUserId(user.userId)) return Response.json({ error: "Accès réservé" }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { email?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const account = await env.DB.prepare("SELECT id FROM local_users WHERE email = ? LIMIT 1").bind(email).first();
  if (!account) return Response.json({ error: "Aucun compte BARAFOR ne correspond à cette adresse." }, { status: 404 });
  const code = createResetCode();
  await env.DB.prepare("INSERT INTO password_reset_codes(code_hash, email, created_by, expires_at, created_at) VALUES(?, ?, ?, datetime('now', '+30 minutes'), CURRENT_TIMESTAMP)")
    .bind(await hashResetCode(code), email, user.userId).run();
  return Response.json({ code, email, expiresInMinutes: 30 }, { status: 201 });
}
