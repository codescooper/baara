import { env } from "../../../../../server/runtime.ts";

import { hashInviteCode } from "../../../../lib/beta-invites";
import {
  createGoogleAuthorization,
  createOAuthSecret,
  googleAuthConfigured,
  hashOAuthState,
  safeReturnPath,
} from "../../../../lib/google-auth";

export async function GET(request: Request) {
  if (!googleAuthConfigured()) {
    return Response.redirect(new URL("/connexion?google_error=unavailable", request.url));
  }
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "register" ? "register" : "login";
  const invite = url.searchParams.get("invitation") || "";
  if (mode === "register" && !invite) {
    return Response.redirect(new URL("/connexion?mode=register&google_error=invite_required", request.url));
  }

  const state = createOAuthSecret();
  const verifier = createOAuthSecret();
  const nonce = createOAuthSecret();
  const stateHash = await hashOAuthState(state);
  const inviteHash = invite ? await hashInviteCode(invite) : null;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_login_states WHERE expires_at <= ?").bind(new Date().toISOString()),
    env.DB.prepare("INSERT INTO oauth_login_states(state_hash, code_verifier, nonce, return_to, mode, invite_code_hash, expires_at, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)")
      .bind(stateHash, verifier, nonce, safeReturnPath(url.searchParams.get("return_to")), mode, inviteHash, expiresAt),
  ]);
  return Response.redirect(await createGoogleAuthorization(request, state, verifier, nonce));
}
