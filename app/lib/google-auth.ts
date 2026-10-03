import { createRemoteJWKSet, jwtVerify } from "jose";

import { hashSessionToken, randomHex } from "./auth-crypto";
export { safeReturnPath } from "./oauth-utils";

const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export type GoogleIdentity = {
  subject: string;
  email: string;
  name: string;
};

export function googleAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri(request: Request) {
  const origin = process.env.GOOGLE_REDIRECT_ORIGIN?.replace(/\/$/, "") || new URL(request.url).origin;
  return `${origin}/api/auth/google/callback`;
}

const base64Url = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

export async function createGoogleAuthorization(request: Request, state: string, verifier: string, nonce: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID || "");
  url.searchParams.set("redirect_uri", googleRedirectUri(request));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", base64Url(new Uint8Array(digest)));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url;
}

export async function exchangeGoogleCode(request: Request, code: string, verifier: string, expectedNonce: string): Promise<GoogleIdentity> {
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: googleRedirectUri(request),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  const payload = await response.json().catch(() => ({})) as { id_token?: string };
  if (!response.ok || !payload.id_token) throw new Error("GOOGLE_TOKEN_EXCHANGE_FAILED");

  const verified = await jwtVerify(payload.id_token, GOOGLE_JWKS, {
    audience: process.env.GOOGLE_CLIENT_ID,
    issuer: ["https://accounts.google.com", "accounts.google.com"],
  });
  const claims = verified.payload;
  if (claims.nonce !== expectedNonce || claims.email_verified !== true || typeof claims.sub !== "string" || typeof claims.email !== "string") {
    throw new Error("GOOGLE_IDENTITY_INVALID");
  }
  return {
    subject: claims.sub,
    email: claims.email.trim().toLowerCase(),
    name: typeof claims.name === "string" && claims.name.trim() ? claims.name.trim().slice(0, 80) : claims.email.split("@")[0],
  };
}

export const createOAuthSecret = () => randomHex(32);
export const hashOAuthState = (state: string) => hashSessionToken(state);
