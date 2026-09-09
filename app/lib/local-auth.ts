import { env } from "cloudflare:workers";
import {
  hashPassword,
  hashSessionToken,
  randomHex,
  secureEqual,
} from "./auth-crypto";

const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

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

export const localSessionCookie = (token: string) =>
  `baara-session=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_DURATION_SECONDS}`;

export const expiredLocalSessionCookie = () =>
  "baara-session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0";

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

export const isSameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
};
