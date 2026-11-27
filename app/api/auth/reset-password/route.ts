import { env } from "../../../../server/runtime.ts";
import { createSessionValues, hashPassword, isAuthRateLimited, isSameOrigin, localSessionCookie, normalizeEmail, randomHex, recordAuthFailure, secureEqual, clearAuthFailures } from "../../../lib/local-auth";
import { hashResetCode, normalizeResetCode } from "../../../lib/password-resets";

async function resetPassword(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: { email?: unknown; code?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const code = typeof body.code === "string" ? normalizeResetCode(body.code) : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128 || !/^RESET-[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/.test(code))
    return Response.json({ error: "Vérifiez l’adresse, le code et le nouveau mot de passe." }, { status: 400 });
  if (await isAuthRateLimited(request, `reset:${email}`)) return Response.json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, { status: 429 });

  const codeHash = await hashResetCode(code);
  const [account, reset] = await Promise.all([
    env.DB.prepare("SELECT id FROM local_users u WHERE email = ? AND NOT EXISTS(SELECT 1 FROM platform_suspensions b WHERE b.user_id=u.id) LIMIT 1").bind(email).first<{ id: string }>(),
    env.DB.prepare("SELECT code_hash FROM password_reset_codes WHERE code_hash = ? AND email = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP LIMIT 1").bind(codeHash, email).first<{ code_hash: string }>(),
  ]);
  const emergencyEmail = normalizeEmail(process.env.BAARA_BOOTSTRAP_ADMIN_EMAIL || "");
  const emergencyCode = process.env.BAARA_EMERGENCY_RESET_CODE || "";
  const emergencyHash = emergencyCode ? await hashResetCode(emergencyCode) : "";
  const emergencyUsed = emergencyHash ? await env.DB.prepare("SELECT code_hash FROM password_reset_codes WHERE code_hash = ? LIMIT 1").bind(emergencyHash).first() : null;
  const emergencyValid = Boolean(account && email === emergencyEmail && emergencyHash && !emergencyUsed && secureEqual(codeHash, emergencyHash));
  if (!account || (!reset && !emergencyValid)) {
    await recordAuthFailure(request, `reset:${email}`);
    return Response.json({ error: "Code incorrect ou expiré. Demandez un nouveau code à l’équipe BARAFOR." }, { status: 401 });
  }

  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  const session = await createSessionValues();
  const useCode = reset
    ? env.DB.prepare("UPDATE password_reset_codes SET used_at = CURRENT_TIMESTAMP WHERE email = ? AND used_at IS NULL").bind(email)
    : env.DB.prepare("INSERT INTO password_reset_codes(code_hash, email, created_by, expires_at, created_at, used_at) VALUES(?, ?, 'emergency', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(codeHash, email);
  await env.DB.batch([
    env.DB.prepare("UPDATE local_users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(passwordHash, salt, account.id),
    env.DB.prepare("DELETE FROM local_sessions WHERE user_id = ?").bind(account.id),
    useCode,
    env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(session.tokenHash, account.id, session.expiresAt),
  ]);
  await clearAuthFailures(request, `reset:${email}`);
  await clearAuthFailures(request, email);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": localSessionCookie(session.token) } });
}

export async function POST(request: Request) {
  try { return await resetPassword(request); }
  catch (error) {
    console.error("Password reset failed", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "La récupération a rencontré un problème. Réessayez dans un instant." }, { status: 500 });
  }
}
