import { env } from "cloudflare:workers";

import {
  createSessionValues,
  hashPassword,
  isAuthRateLimited,
  isSameOrigin,
  localSessionCookie,
  normalizeEmail,
  recordAuthFailure,
  randomHex,
} from "../../../lib/local-auth";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  }

  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Données invalides" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (await isAuthRateLimited(request, "__registration__", 10)) {
    return Response.json({ error: "Trop de créations de compte. Réessayez dans 15 minutes." }, { status: 429 });
  }

  if (name.length < 2 || name.length > 80) {
    return Response.json({ error: "Indiquez un nom valide" }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return Response.json({ error: "Adresse e-mail invalide" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return Response.json(
      { error: "Le mot de passe doit contenir au moins 8 caractères" },
      { status: 400 },
    );
  }

  const existing = await env.DB.prepare(
    "SELECT id FROM local_users WHERE email = ? LIMIT 1",
  ).bind(email).first();
  if (existing) {
    return Response.json({ error: "Un compte utilise déjà cet e-mail" }, { status: 409 });
  }

  const userId = crypto.randomUUID();
  await recordAuthFailure(request, "__registration__");
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  const session = await createSessionValues();

  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
      ).bind(userId, name, email, passwordHash, salt),
      env.DB.prepare(
        "INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)",
      ).bind(session.tokenHash, userId, session.expiresAt),
      env.DB.prepare(
        "INSERT INTO subscriptions(owner_id, plan, status, monthly_amount, currency, provider, updated_at) VALUES(?, 'boutique', 'pending', 10000, 'XOF', 'geniuspay', CURRENT_TIMESTAMP)",
      ).bind(userId),
    ]);
  } catch {
    return Response.json({ error: "Impossible de créer ce compte" }, { status: 409 });
  }

  return Response.json(
    { ok: true },
    { status: 201, headers: { "Set-Cookie": localSessionCookie(session.token) } },
  );
}
