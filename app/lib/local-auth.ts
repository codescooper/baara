import { env } from "cloudflare:workers";
import {
  hashPassword,
  hashSessionToken,
  randomHex,
  secureEqual,
} from "./auth-crypto";

// A shop can remain open on a shared mobile device for several days. The
// session stays revocable from logout/team suspension, while avoiding weekly
// interruptions in the middle of an operation.
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30;

export { hashPassword, randomHex, secureEqual };

export const createSessionValues = async () => {
  const token = randomHex(32);
  return {
    token,
    tokenHash: await hashSessionToken(token),
    expiresAt: new Date(
      Date.now() + SESSION_DURATION_SECONDS * 1000,
    ).toISOString(),
  };
};

const secureCookie = () => process.env.NODE_ENV === "production" ? "; Secure" : "";

export const localSessionCookie = (token: string) =>
  `baara-session=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_DURATION_SECONDS}${secureCookie()}`;

export const expiredLocalSessionCookie = () =>
  `baara-session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureCookie()}`;

export const getLocalSessionUser = async (token: string) => {
  const tokenHash = await hashSessionToken(token);
  return env.DB.prepare(
    "SELECT u.id, u.name, u.email FROM local_sessions s JOIN local_users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? LIMIT 1",
  )
    .bind(tokenHash, new Date().toISOString())
    .first<{ id: string; name: string; email: string }>();
};

export const deleteLocalSession = async (token: string) => {
  await env.DB.prepare("DELETE FROM local_sessions WHERE token_hash = ?")
    .bind(await hashSessionToken(token))
    .run();
};

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const authRateKey = async (request: Request, email: string) => {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return hashSessionToken(`${normalizeEmail(email)}|${ip}`);
};

export const isAuthRateLimited = async (request: Request, email: string, limit = 5) => {
  const key = await authRateKey(request, email);
  const row = await env.DB.prepare("SELECT failures, window_started_at FROM auth_rate_limits WHERE key_hash = ? LIMIT 1").bind(key).first<{ failures: number; window_started_at: string }>();
  return Boolean(row && row.failures >= limit && Date.now() - new Date(row.window_started_at).getTime() < 15 * 60 * 1000);
};

export const recordAuthFailure = async (request: Request, email: string) => {
  const key = await authRateKey(request, email);
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO auth_rate_limits(key_hash, failures, window_started_at) VALUES(?, 1, CURRENT_TIMESTAMP) ON CONFLICT(key_hash) DO UPDATE SET failures = CASE WHEN window_started_at < ? THEN 1 ELSE failures + 1 END, window_started_at = CASE WHEN window_started_at < ? THEN CURRENT_TIMESTAMP ELSE window_started_at END").bind(key, cutoff, cutoff).run();
};

export const clearAuthFailures = async (request: Request, email: string) => {
  await env.DB.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(await authRateKey(request, email)).run();
};

export const isSameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
};
