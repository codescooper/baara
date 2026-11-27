import { env } from "../../../../../server/runtime.ts";

import { betaInvitesRequired } from "../../../../lib/beta-invites";
import { hashPassword, randomHex } from "../../../../lib/auth-crypto";
import { createSessionValues, localSessionCookie } from "../../../../lib/local-auth";
import { exchangeGoogleCode, googleAuthConfigured, hashOAuthState, safeReturnPath } from "../../../../lib/google-auth";

type OAuthState = {
  code_verifier: string;
  nonce: string;
  return_to: string;
  mode: string;
  invite_code_hash: string | null;
};

const connexionError = (request: Request, error: string, mode = "login") => {
  const target = new URL("/connexion", request.url);
  target.searchParams.set("google_error", error);
  if (mode === "register") target.searchParams.set("mode", "register");
  return Response.redirect(target);
};

export async function GET(request: Request) {
  if (!googleAuthConfigured()) return connexionError(request, "unavailable");
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return connexionError(request, "cancelled");
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state) return connexionError(request, "invalid_response");

  const stateHash = await hashOAuthState(state);
  const stored = await env.DB.prepare(
    "SELECT code_verifier, nonce, return_to, mode, invite_code_hash FROM oauth_login_states WHERE state_hash = ? AND expires_at > ? LIMIT 1",
  ).bind(stateHash, new Date().toISOString()).first<OAuthState>();
  if (!stored) return connexionError(request, "expired");
  await env.DB.prepare("DELETE FROM oauth_login_states WHERE state_hash = ?").bind(stateHash).run();

  try {
    const identity = await exchangeGoogleCode(request, code, stored.code_verifier, stored.nonce);
    const linked = await env.DB.prepare(
      "SELECT u.id FROM oauth_accounts o JOIN local_users u ON u.id = o.user_id WHERE o.provider = 'google' AND o.provider_subject = ? LIMIT 1",
    ).bind(identity.subject).first<{ id: string }>();
    let userId = linked?.id || "";

    if (!userId) {
      const existing = await env.DB.prepare("SELECT id FROM local_users WHERE email = ? LIMIT 1").bind(identity.email).first<{ id: string }>();
      userId = existing?.id || "";
      if (!userId) {
        if (stored.mode !== "register") return connexionError(request, "account_missing");
        const invitationRequired=betaInvitesRequired();
        if (invitationRequired) {
          const invite = stored.invite_code_hash ? await env.DB.prepare(
            "SELECT code_hash FROM beta_invites WHERE code_hash = ? AND email = ? AND used_by IS NULL AND expires_at > CURRENT_TIMESTAMP LIMIT 1",
          ).bind(stored.invite_code_hash, identity.email).first<{ code_hash: string }>() : null;
          if (!invite) return connexionError(request, "invite_invalid", "register");
        }
        userId = crypto.randomUUID();
        const salt = randomHex(16);
        const passwordHash = await hashPassword(randomHex(48), salt);
        const operations = [
          env.DB.prepare("INSERT INTO local_users(id, name, email, password_hash, password_salt, created_at) VALUES(?, ?, ?, ?, ?, CURRENT_TIMESTAMP)").bind(userId, identity.name, identity.email, passwordHash, salt),
          env.DB.prepare("INSERT INTO subscriptions(owner_id, plan, status, monthly_amount, currency, provider, updated_at) VALUES(?, 'boutique', 'pending', 10000, 'XOF', 'geniuspay', CURRENT_TIMESTAMP)").bind(userId),
        ];
        if (invitationRequired && stored.invite_code_hash) operations.push(env.DB.prepare("UPDATE beta_invites SET used_by = ?, used_at = CURRENT_TIMESTAMP WHERE code_hash = ? AND email = ? AND used_by IS NULL AND expires_at > CURRENT_TIMESTAMP").bind(userId, stored.invite_code_hash, identity.email));
        await env.DB.batch(operations,invitationRequired ? operations.length-1 : undefined);
      }
      await env.DB.prepare("INSERT INTO oauth_accounts(provider, provider_subject, user_id, email, created_at, updated_at) VALUES('google', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(identity.subject, userId, identity.email).run();
    } else {
      await env.DB.prepare("UPDATE oauth_accounts SET email = ?, updated_at = CURRENT_TIMESTAMP WHERE provider = 'google' AND provider_subject = ?").bind(identity.email, identity.subject).run();
    }

    if (await env.DB.prepare("SELECT 1 FROM platform_suspensions WHERE user_id=?").bind(userId).first()) return connexionError(request,"account_missing");
    const session = await createSessionValues();
    await env.DB.prepare("INSERT INTO local_sessions(token_hash, user_id, expires_at, created_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(session.tokenHash, userId, session.expiresAt).run();
    return new Response(null, {
      status: 302,
      headers: {
        Location: new URL(safeReturnPath(stored.return_to), request.url).toString(),
        "Set-Cookie": localSessionCookie(session.token),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Google sign-in failed", error instanceof Error ? error.message : "unknown error");
    return connexionError(request, "failed", stored.mode);
  }
}
