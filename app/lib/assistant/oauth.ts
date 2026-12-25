import { env } from "../../../server/runtime.ts";
import type { ChatGPTUser } from "../../chatgpt-auth";
import { hashSessionToken, randomHex, secureEqual } from "../auth-crypto";

// Assistant du commerçant (MCP) — OAuth 2.1 authorization server, kept inside BARAFOR.
// An assistant (Claude, ChatGPT…) registers itself, the person signs in to BARAFOR, picks
// ONE shop and "lecture seule" or "lecture et écriture", and the assistant receives a
// short-lived access token plus a rotating refresh token. Public clients only (no client
// secret), PKCE S256 mandatory, exact redirect addresses, tokens stored as hashes.

export const SCOPE_READ = "boutique.lecture";
export const SCOPE_WRITE = "boutique.ecriture";
export const SCOPES = [SCOPE_READ, SCOPE_WRITE] as const;
export type AssistantScope = "read" | "write";

const CODE_SECONDS = 5 * 60;
const ACCESS_SECONDS = 60 * 60;
const REFRESH_SECONDS = 60 * 24 * 60 * 60;
const MAX_CLIENTS = 5000;
const MAX_REDIRECTS = 10;

/** The address people and assistants reach BARAFOR at. Only operator configuration defines
 * it in production; forwarding headers are never trusted (same rule as isSameOrigin). */
export function publicOrigin(request: Request): string {
  const configured = process.env.BAARA_PUBLIC_ORIGIN?.trim();
  try {
    if (configured) return new URL(configured).origin;
  } catch { /* fall through */ }
  return new URL(request.url).origin;
}

/** Canonical address of the MCP server: the audience of every token issued here. */
export const mcpResource = (origin: string) => `${origin}/api/mcp`;

export const scopeString = (scope: AssistantScope) => scope === "write" ? `${SCOPE_READ} ${SCOPE_WRITE}` : SCOPE_READ;
export const requestedScope = (value: string | null | undefined): AssistantScope =>
  (value || "").split(/\s+/).includes(SCOPE_WRITE) ? "write" : "read";

// Redirect addresses: HTTPS, or the person's own computer (desktop assistants listen on a
// local port). No fragment, no credentials. Compared exactly at authorization time.
export function validRedirectUri(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

const cleanName = (value: unknown) => {
  const name = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().replace(/\s+/g, " ").slice(0, 80) : "";
  return name || "Assistant";
};

export type OAuthClient = { clientId: string; clientName: string; redirectUris: string[] };

export async function registerClient(input: { client_name?: unknown; redirect_uris?: unknown }): Promise<OAuthClient | { error: string; description: string }> {
  const uris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
  if (!uris.length || uris.length > MAX_REDIRECTS || !uris.every(validRedirectUri)) {
    return { error: "invalid_redirect_uri", description: "redirect_uris must be 1 to 10 https (or localhost) addresses without fragment." };
  }
  const client: OAuthClient = { clientId: `bfc_${randomHex(16)}`, clientName: cleanName(input.client_name), redirectUris: [...new Set(uris as string[])] };
  const now = new Date().toISOString();
  await env.DB.batch([
    // Registration is open by design (the standard asks for it): applications that never
    // obtained a connection are dropped, oldest first, so the table cannot grow without limit.
    env.DB.prepare("DELETE FROM oauth_clients WHERE client_id IN (SELECT c.client_id FROM oauth_clients c WHERE NOT EXISTS(SELECT 1 FROM assistant_connections a WHERE a.client_id = c.client_id) ORDER BY c.created_at DESC LIMIT -1 OFFSET ?)").bind(MAX_CLIENTS),
    env.DB.prepare("INSERT INTO oauth_clients(client_id, client_name, redirect_uris_json, created_at) VALUES(?, ?, ?, ?)").bind(client.clientId, client.clientName, JSON.stringify(client.redirectUris), now),
  ]);
  return client;
}

export async function getClient(clientId: string | null | undefined): Promise<OAuthClient | null> {
  if (!clientId || !/^bfc_[0-9a-f]{32}$/.test(clientId)) return null;
  const row = await env.DB.prepare("SELECT client_id, client_name, redirect_uris_json FROM oauth_clients WHERE client_id = ?").bind(clientId).first<{ client_id: string; client_name: string; redirect_uris_json: string }>();
  if (!row) return null;
  let redirectUris: string[] = [];
  try { redirectUris = (JSON.parse(row.redirect_uris_json) as unknown[]).filter(validRedirectUri); } catch { redirectUris = []; }
  return { clientId: row.client_id, clientName: row.client_name, redirectUris };
}

/** What an assistant asks for. Returns a readable refusal when the request cannot be shown. */
export type AuthorizationRequest = { client: OAuthClient; redirectUri: string; codeChallenge: string; state: string; scope: AssistantScope; resource: string };

export async function parseAuthorizationRequest(params: URLSearchParams, origin: string): Promise<AuthorizationRequest | { refusal: string }> {
  const client = await getClient(params.get("client_id"));
  if (!client) return { refusal: "Cette application n’est pas enregistrée auprès de BARAFOR. Relancez la connexion depuis votre assistant." };
  const redirectUri = params.get("redirect_uri") || "";
  if (!client.redirectUris.includes(redirectUri)) return { refusal: "L’adresse de retour de cette application ne correspond pas à celle qu’elle a enregistrée." };
  if (params.get("response_type") !== "code") return { refusal: "Cette demande de connexion n’est pas prise en charge." };
  const codeChallenge = params.get("code_challenge") || "";
  if (params.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) return { refusal: "Cette application n’utilise pas la protection exigée (PKCE S256)." };
  const resource = params.get("resource");
  if (resource && resource.replace(/\/$/, "") !== mcpResource(origin)) return { refusal: "Cette demande vise un autre service que BARAFOR." };
  return { client, redirectUri, codeChallenge, state: (params.get("state") || "").slice(0, 500), scope: requestedScope(params.get("scope")), resource: mcpResource(origin) };
}

export async function createAuthorizationCode(input: { request: AuthorizationRequest; userId: string; shopId: string; scope: AssistantScope }): Promise<string> {
  const code = randomHex(32);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_auth_codes WHERE expires_at < ?").bind(new Date(now - 3600_000).toISOString()),
    env.DB.prepare("INSERT INTO oauth_auth_codes(code_hash, client_id, user_id, shop_id, scope, redirect_uri, code_challenge, resource, expires_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(await hashSessionToken(code), input.request.client.clientId, input.userId, input.shopId, input.scope, input.request.redirectUri, input.request.codeChallenge, input.request.resource, new Date(now + CODE_SECONDS * 1000).toISOString()),
  ]);
  return code;
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const pkceChallenge = async (verifier: string) => base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));

export type TokenResponse = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
export type TokenError = { error: "invalid_grant" | "invalid_client" | "invalid_request" | "unsupported_grant_type" | "invalid_target"; error_description: string };

const newTokens = async () => {
  const access = `bfa_${randomHex(32)}`;
  const refresh = `bfr_${randomHex(32)}`;
  const now = Date.now();
  return {
    access, refresh,
    accessHash: await hashSessionToken(access), refreshHash: await hashSessionToken(refresh),
    accessExpiresAt: new Date(now + ACCESS_SECONDS * 1000).toISOString(), refreshExpiresAt: new Date(now + REFRESH_SECONDS * 1000).toISOString(),
  };
};
const tokenResponse = (tokens: { access: string; refresh: string }, scope: AssistantScope): TokenResponse =>
  ({ access_token: tokens.access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: tokens.refresh, scope: scopeString(scope) });
const invalidGrant = (description: string): TokenError => ({ error: "invalid_grant", error_description: description });

export async function exchangeAuthorizationCode(input: { code: string; clientId: string; redirectUri: string; codeVerifier: string; resource?: string | null }, origin: string): Promise<TokenResponse | TokenError> {
  const client = await getClient(input.clientId);
  if (!client) return { error: "invalid_client", error_description: "Unknown client." };
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(input.codeVerifier)) return { error: "invalid_request", error_description: "code_verifier is missing or malformed." };
  if (input.resource && input.resource.replace(/\/$/, "") !== mcpResource(origin)) return { error: "invalid_target", error_description: "This authorization server only issues tokens for the BARAFOR MCP server." };
  const codeHash = await hashSessionToken(input.code);
  const now = new Date().toISOString();
  // The code is burnt first: a second use finds nothing to claim.
  const claimed = await env.DB.prepare("UPDATE oauth_auth_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?").bind(now, codeHash, now).run();
  if (claimed.meta.changes !== 1) return invalidGrant("Authorization code is invalid, expired or already used.");
  const row = await env.DB.prepare("SELECT client_id, user_id, shop_id, scope, redirect_uri, code_challenge FROM oauth_auth_codes WHERE code_hash = ?").bind(codeHash)
    .first<{ client_id: string; user_id: string; shop_id: string; scope: string; redirect_uri: string; code_challenge: string }>();
  if (!row || row.client_id !== client.clientId || row.redirect_uri !== input.redirectUri) return invalidGrant("Authorization code was issued to another client or redirect address.");
  if (!secureEqual(await pkceChallenge(input.codeVerifier), row.code_challenge)) return invalidGrant("PKCE verification failed.");
  const scope: AssistantScope = row.scope === "write" ? "write" : "read";
  const tokens = await newTokens();
  await env.DB.prepare("INSERT INTO assistant_connections(id, user_id, shop_id, client_id, client_name, scope, access_hash, access_expires_at, refresh_hash, refresh_expires_at, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), row.user_id, row.shop_id, client.clientId, client.clientName, scope, tokens.accessHash, tokens.accessExpiresAt, tokens.refreshHash, tokens.refreshExpiresAt, now).run();
  return tokenResponse(tokens, scope);
}

export async function refreshTokens(input: { refreshToken: string; clientId: string }): Promise<TokenResponse | TokenError> {
  const hash = await hashSessionToken(input.refreshToken);
  const now = new Date().toISOString();
  const row = await env.DB.prepare("SELECT id, client_id, scope, refresh_expires_at, revoked_at FROM assistant_connections WHERE refresh_hash = ?").bind(hash)
    .first<{ id: string; client_id: string; scope: string; refresh_expires_at: string; revoked_at: string | null }>();
  if (!row) {
    // A refresh token that was already replaced is presented again: either a lost answer or
    // a stolen token. The connection is cut; the person reconnects the assistant.
    await env.DB.prepare("UPDATE assistant_connections SET revoked_at = ? WHERE previous_refresh_hash = ? AND revoked_at IS NULL").bind(now, hash).run();
    return invalidGrant("Refresh token is invalid.");
  }
  if (row.client_id !== input.clientId) return invalidGrant("Refresh token was issued to another client.");
  if (row.revoked_at || row.refresh_expires_at <= now) return invalidGrant("This connection has ended. Connect the assistant again.");
  const tokens = await newTokens();
  const rotated = await env.DB.prepare("UPDATE assistant_connections SET access_hash = ?, access_expires_at = ?, refresh_hash = ?, previous_refresh_hash = ?, refresh_expires_at = ? WHERE id = ? AND refresh_hash = ? AND revoked_at IS NULL")
    .bind(tokens.accessHash, tokens.accessExpiresAt, tokens.refreshHash, hash, tokens.refreshExpiresAt, row.id, hash).run();
  if (rotated.meta.changes !== 1) return invalidGrant("Refresh token is invalid.");
  return tokenResponse(tokens, row.scope === "write" ? "write" : "read");
}

export type AssistantSession = { connectionId: string; user: ChatGPTUser; shopId: string; scope: AssistantScope; assistantName: string };

/** Resolves a bearer token. Null when unknown, expired, revoked, or when the account is
 * gone or suspended on the platform. Shop access itself is checked again by each handler. */
export async function resolveAccessToken(token: string): Promise<AssistantSession | null> {
  if (!/^bfa_[0-9a-f]{64}$/.test(token)) return null;
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    "SELECT a.id, a.shop_id, a.scope, a.client_name, a.last_used_at, u.id AS user_id, u.name, u.email FROM assistant_connections a JOIN local_users u ON u.id = a.user_id WHERE a.access_hash = ? AND a.revoked_at IS NULL AND a.access_expires_at > ? AND NOT EXISTS(SELECT 1 FROM platform_suspensions b WHERE b.user_id = u.id) LIMIT 1",
  ).bind(await hashSessionToken(token), now).first<{ id: string; shop_id: string; scope: string; client_name: string; last_used_at: string | null; user_id: string; name: string; email: string }>();
  if (!row) return null;
  if (!row.last_used_at || Date.parse(row.last_used_at) < Date.now() - 5 * 60_000) {
    await env.DB.prepare("UPDATE assistant_connections SET last_used_at = ? WHERE id = ?").bind(now, row.id).run();
  }
  return {
    connectionId: row.id, shopId: row.shop_id, scope: row.scope === "write" ? "write" : "read", assistantName: row.client_name,
    user: { userId: row.user_id, displayName: row.name, email: row.email, fullName: row.name, authProvider: "local" },
  };
}

export type ConnectionRow = { id: string; assistantName: string; shopId: string; shopName: string; scope: AssistantScope; createdAt: string; lastUsedAt: string | null; mine: boolean; accountName: string };

/** Connections this account opened, plus those other people opened on the shops it owns. */
export async function listConnections(userId: string): Promise<ConnectionRow[]> {
  const now = new Date().toISOString();
  const rows = await env.DB.prepare(
    "SELECT a.id, a.client_name, a.shop_id, a.scope, a.created_at, a.last_used_at, a.user_id, u.name AS account_name, json_extract(s.payload, '$.shop.name') AS shop_name FROM assistant_connections a LEFT JOIN local_users u ON u.id = a.user_id LEFT JOIN user_snapshots s ON s.owner_id = a.shop_id WHERE a.revoked_at IS NULL AND a.refresh_expires_at > ? AND (a.user_id = ? OR a.shop_id = ? OR a.shop_id IN (SELECT id FROM shops WHERE owner_user_id = ? AND archived_at IS NULL)) ORDER BY a.created_at DESC LIMIT 100",
  ).bind(now, userId, userId, userId).all<{ id: string; client_name: string; shop_id: string; scope: string; created_at: string; last_used_at: string | null; user_id: string; account_name: string | null; shop_name: string | null }>();
  return rows.results.map((row) => ({
    id: row.id, assistantName: row.client_name, shopId: row.shop_id, shopName: row.shop_name || "Boutique", scope: row.scope === "write" ? "write" : "read",
    createdAt: row.created_at, lastUsedAt: row.last_used_at, mine: row.user_id === userId, accountName: row.account_name || "",
  }));
}

/** Cuts a connection: by the person who opened it, or by the owner of the shop it reaches. */
export async function revokeConnection(userId: string, connectionId: string): Promise<boolean> {
  const result = await env.DB.prepare(
    "UPDATE assistant_connections SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL AND (user_id = ? OR shop_id = ? OR shop_id IN (SELECT id FROM shops WHERE owner_user_id = ? AND archived_at IS NULL))",
  ).bind(new Date().toISOString(), connectionId, userId, userId, userId).run();
  return result.meta.changes === 1;
}
