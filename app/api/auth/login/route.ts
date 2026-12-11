import { env } from "../../../../server/runtime.ts";
import { withKeyLock } from '../../../../server/locks.ts';

import {
  createSessionValues,
  clientAddressKey,
  hashPassword,
  loginLimits,
  isSameOrigin,
  localSessionCookie,
  normalizeEmail,
  recordAuthFailure,
  secureEqual,
  clearAuthFailures,
} from "../../../lib/local-auth";

const tooManyAttempts = () => Response.json(
  { error: "Trop de tentatives. Réessayez dans 15 minutes." },
  { status: 429, headers: { "Retry-After": "900", "Cache-Control": "private, no-store" } },
);

async function login(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Données invalides" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";
  // Two separate counters: the (account, address) pair stops a burst aimed at one
  // victim, the account ceiling catches distributed attempts. The answer stays 429 for
  // every address, so it never reveals whether the account exists.
  const limits = await loginLimits(request, email);
  // Only this address's own burst is refused before the password check. The account
  // ceiling never refuses the right password (AUDIT P1-8); without a verified client
  // address every visitor shares one pair, so even that one waits for the password.
  if (limits.pair && clientAddressKey(request) !== "untrusted-proxy") return tooManyAttempts();
  const limited = limits.pair || limits.account;
  const user = await env.DB.prepare(
    "SELECT id, password_hash, password_salt FROM local_users u WHERE email = ? AND NOT EXISTS(SELECT 1 FROM platform_suspensions b WHERE b.user_id=u.id) LIMIT 1",
  )
    .bind(email)
    .first<{ id: string; password_hash: string; password_salt: string }>();

  const candidateHash = await withKeyLock('password-verification', () => hashPassword(
    password.slice(0, 128),
    user?.password_salt ?? "00000000000000000000000000000000",
  ));
  if (!user || password.length > 128 || !secureEqual(candidateHash, user.password_hash)) {
    if (limited) return tooManyAttempts();
    await recordAuthFailure(request, email);
    return Response.json({ error: "E-mail ou mot de passe incorrect" }, { status: 401 });
  }

  await clearAuthFailures(request, email);
  await env.DB.prepare("DELETE FROM local_sessions WHERE user_id = ? AND expires_at <= ?").bind(user.id, new Date().toISOString()).run();

  const session = await createSessionValues();
  await env.DB.prepare(
    "INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)",
  )
    .bind(session.tokenHash, user.id, session.expiresAt)
    .run();

  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": localSessionCookie(session.token) } },
  );
}

export async function POST(request: Request) {
  try {
    return await login(request);
  } catch (error) {
    if (error instanceof Error && error.message === 'operation_busy') return tooManyAttempts();
    console.error("Login failed", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "La connexion a rencontré un problème. Réessayez dans un instant." }, { status: 500 });
  }
}
