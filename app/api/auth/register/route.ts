import { env } from "../../../../server/runtime.ts";

import {
  createSessionValues,
  clearRateFailures,
  hashPassword,
  isRateLimited,
  isSameOrigin,
  localSessionCookie,
  normalizeEmail,
  randomHex,
  recordRateFailures,
  registrationRateBuckets,
} from "../../../lib/local-auth";
import { betaInvitesRequired, getBootstrapAdmin, hashInviteCode } from "../../../lib/beta-invites";

async function register(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  }

  let body: { name?: unknown; email?: unknown; password?: unknown; inviteCode?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Données invalides" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";
  const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode : "";

  // Registrations are counted per address only for refused creations: a run of
  // successful signups must never freeze the service for everybody (AUDIT S1).
  if (await isRateLimited(registrationRateBuckets(request, email))) {
    return Response.json(
      { error: "Trop de créations de compte. Réessayez dans 15 minutes." },
      { status: 429, headers: { "Retry-After": "900", "Cache-Control": "private, no-store" } },
    );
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
    await recordRateFailures(registrationRateBuckets(request, email));
    return Response.json({ error: "Un compte utilise déjà cet e-mail" }, { status: 409 });
  }

  let inviteHash = "";
  let bootstrapUserId = "";
  if (betaInvitesRequired()) {
    inviteHash = await hashInviteCode(inviteCode);
    const invite = await env.DB.prepare(
      "SELECT code_hash FROM beta_invites WHERE code_hash = ? AND email = ? AND used_by IS NULL AND expires_at > CURRENT_TIMESTAMP LIMIT 1",
    ).bind(inviteHash, email).first();
    if (!invite) {
      const bootstrap = await getBootstrapAdmin(email, inviteCode);
      const users = bootstrap
        ? await env.DB.prepare("SELECT COUNT(*) AS count FROM local_users").first<{ count: number }>()
        : null;
      if (!bootstrap || Number(users?.count || 0) !== 0) {
        await recordRateFailures(registrationRateBuckets(request, email));
        return Response.json({ error: "Invitation invalide, expirée ou prévue pour une autre adresse." }, { status: 403 });
      }
      bootstrapUserId = bootstrap.userId;
      inviteHash = "";
    }
  }

  const userId = bootstrapUserId || crypto.randomUUID();
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  const session = await createSessionValues();

  try {
    const operations = [
      env.DB.prepare(
        "INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
      ).bind(userId, name, email, passwordHash, salt),
      env.DB.prepare(
        "INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)",
      ).bind(session.tokenHash, userId, session.expiresAt),
      env.DB.prepare(
        "INSERT INTO subscriptions(owner_id, plan, status, monthly_amount, currency, provider, updated_at) VALUES(?, 'boutique', 'pending', 10000, 'XOF', 'geniuspay', CURRENT_TIMESTAMP)",
      ).bind(userId),
    ];
    if (inviteHash) {
      operations.push(env.DB.prepare(
        "UPDATE beta_invites SET used_by = ?, used_at = CURRENT_TIMESTAMP WHERE code_hash = ? AND email = ? AND used_by IS NULL AND expires_at > CURRENT_TIMESTAMP",
      ).bind(userId, inviteHash, email));
    }
    await env.DB.batch(operations,inviteHash ? operations.length-1 : undefined);
  } catch {
    return Response.json({ error: "Impossible de créer ce compte" }, { status: 409 });
  }

  await clearRateFailures(registrationRateBuckets(request, email));
  return Response.json(
    { ok: true },
    { status: 201, headers: { "Set-Cookie": localSessionCookie(session.token) } },
  );
}

export async function POST(request: Request) {
  try {
    return await register(request);
  } catch (error) {
    console.error("Registration failed", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "La création du compte a rencontré un problème. Réessayez dans un instant." }, { status: 500 });
  }
}
