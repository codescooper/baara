import { env } from "cloudflare:workers";

const PASSWORD_ITERATIONS = 210_000;
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const hexToBytes = (hex: string) => {
  if (!/^[a-f0-9]+$/i.test(hex) || hex.length % 2 !== 0) {
    throw new Error("Encodage invalide");
  }
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], (byte) => parseInt(byte, 16));
};

export const randomHex = (length = 32) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
};

export const hashPassword = async (password: string, saltHex: string) => {
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: hexToBytes(saltHex),
      iterations: PASSWORD_ITERATIONS,
    },
    passwordKey,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
};

export const hashSessionToken = async (token: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return bytesToHex(new Uint8Array(digest));
};

export const secureEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
};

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
