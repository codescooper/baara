import { env } from "../../server/runtime.ts";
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

// AUDIT P1-12: in production the session cookie carries the __Host- prefix, so the browser
// only accepts it over HTTPS, for this exact host and path / (no sub-domain can set or
// shadow it). Sessions opened before keep working through the old name until they expire
// or the person signs out; a new sign-in only writes the new name.
export const LEGACY_SESSION_COOKIE = "baara-session";
export const sessionCookieName = () => process.env.NODE_ENV === "production" ? "__Host-baara-session" : LEGACY_SESSION_COOKIE;

/** The session token, new cookie name first. */
export const readSessionToken = (store: { get(name: string): { value: string } | undefined }) =>
  store.get(sessionCookieName())?.value || store.get(LEGACY_SESSION_COOKIE)?.value;

export const localSessionCookie = (token: string) =>
  `${sessionCookieName()}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_DURATION_SECONDS}${secureCookie()}`;

/** Clears both names: one Set-Cookie header each. */
export const expiredLocalSessionCookies = () => [...new Set([sessionCookieName(), LEGACY_SESSION_COOKIE])]
  .map((name) => `${name}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureCookie()}`);

export const getLocalSessionUser = async (token: string) => {
  const tokenHash = await hashSessionToken(token);
  return env.DB.prepare(
    "SELECT u.id, u.name, u.email FROM local_sessions s JOIN local_users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND NOT EXISTS(SELECT 1 FROM platform_suspensions b WHERE b.user_id=u.id) LIMIT 1",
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

const RATE_WINDOW_MS = 15 * 60 * 1000;

// Public headers are untrusted unless an explicitly configured proxy replaces them, and
// even then only the LAST hop may be used: a client-supplied X-Forwarded-For keeps its
// leading entries while our own proxy appends the real address (VPS.md:13).
export const clientAddressKey = (request: Request): string => {
  if (process.env.BAARA_TRUST_PROXY_IP !== "true") return "untrusted-proxy";
  const hops = (request.headers.get("x-forwarded-for") || "")
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  const hop = hops[hops.length - 1] || "";
  return /^[0-9a-fA-F:.]{3,64}$/.test(hop) ? addressGroup(hop.toLowerCase()) : "untrusted-proxy";
};

// One IPv6 subscriber usually owns a whole /64: counting each address apart would let
// one phone rotate addresses and look like many people (AUDIT P1-8).
export const addressGroup = (address: string): string => {
  if (!address.includes(":")) return address;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  if (mapped) return mapped[1];
  const [head, tail = ""] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = address.includes("::") && tail ? tail.split(":") : [];
  if (right.some((part) => part.includes(".")) || left.some((part) => part.includes("."))) return address;
  const groups = address.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  if (groups.length !== 8) return address;
  return `${groups.slice(0, 4).map((part) => (parseInt(part, 16) || 0).toString(16)).join(":")}::/64`;
};

export type RateBucket = { scope: string; identity: string; limit: number };

// Login counters are split: an (account, address) pair absorbs a burst against one
// victim, and a much higher account-wide ceiling catches distributed attempts. A single
// address can therefore no longer lock an account out for other addresses.
export const loginRateBuckets = (request: Request, email: string): RateBucket[] => {
  const account = normalizeEmail(email);
  return [
    { scope: "login-pair", identity: `${account}|${clientAddressKey(request)}`, limit: 5 },
    { scope: "login-account", identity: account, limit: 20 },
  ];
};

// Registration never counts a successful creation, so ten legitimate signups can no
// longer freeze every later signup (AUDIT S1). The address bucket is only added when a
// real address is known, otherwise one shared bucket would block the whole service.
export const registrationRateBuckets = (request: Request, email: string): RateBucket[] => {
  const account = normalizeEmail(email);
  const address = clientAddressKey(request);
  const buckets: RateBucket[] = [{ scope: "register-account", identity: account, limit: 5 }];
  if (address !== "untrusted-proxy") buckets.push({ scope: "register-address", identity: address, limit: 20 });
  return buckets;
};

const bucketKey = (bucket: RateBucket) => hashSessionToken(`${bucket.scope}|${bucket.identity}`);
// SQLite CURRENT_TIMESTAMP is UTC without a zone marker: read it as UTC, not as host time.
const windowStart = (value: string) => Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z");

export const isRateLimited = async (buckets: RateBucket[], now = Date.now()) => {
  for (const bucket of buckets) {
    const row = await env.DB.prepare("SELECT failures, window_started_at FROM auth_rate_limits WHERE key_hash = ? LIMIT 1").bind(await bucketKey(bucket)).first<{ failures: number; window_started_at: string }>();
    if (!row || row.failures < bucket.limit) continue;
    if (now - windowStart(row.window_started_at) < RATE_WINDOW_MS) return true;
  }
  return false;
};

export const recordRateFailures = async (buckets: RateBucket[]) => {
  const cutoff = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  for (const bucket of buckets) {
    await env.DB.prepare("INSERT INTO auth_rate_limits(key_hash, failures, window_started_at) VALUES(?, 1, CURRENT_TIMESTAMP) ON CONFLICT(key_hash) DO UPDATE SET failures = CASE WHEN datetime(window_started_at) < datetime(?) THEN 1 ELSE failures + 1 END, window_started_at = CASE WHEN datetime(window_started_at) < datetime(?) THEN CURRENT_TIMESTAMP ELSE window_started_at END").bind(await bucketKey(bucket), cutoff, cutoff).run();
  }
};

export const clearRateFailures = async (buckets: RateBucket[]) => {
  for (const bucket of buckets) {
    await env.DB.prepare("DELETE FROM auth_rate_limits WHERE key_hash = ?").bind(await bucketKey(bucket)).run();
  }
};

// Which counters refuse a sign-in. The (account, address) pair blocks before the password
// is even checked. The account-wide ceiling only ever refuses a WRONG password: counting
// failures from four addresses must never lock the real owner out (AUDIT P1-8).
export const loginLimits = async (request: Request, email: string) => {
  const [pair, account] = loginRateBuckets(request, email);
  return { pair: await isRateLimited([pair]), account: await isRateLimited([account]) };
};

export const isAuthRateLimited = async (request: Request, email: string, limit = 5) => {
  const buckets = loginRateBuckets(request, email);
  return isRateLimited(buckets.map((bucket) => bucket.scope === "login-pair" ? { ...bucket, limit } : bucket));
};

export const recordAuthFailure = async (request: Request, email: string) => {
  await recordRateFailures(loginRateBuckets(request, email));
};

export const clearAuthFailures = async (request: Request, email: string) => {
  await clearRateFailures(loginRateBuckets(request, email));
};

export const isSameOrigin = (request: Request) => {
  // Next may expose its internal http://localhost:3000 URL behind the HTTPS proxy.
  // Only operator configuration defines the public origin, never forwarding headers.
  const configured = process.env.BAARA_PUBLIC_ORIGIN?.trim();
  let expected: string;
  try {
    if (!configured && process.env.NODE_ENV === "production") return false;
    const target = new URL(configured || request.url);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) return false;
    expected = target.origin;
  } catch { return false; }
  const origin = request.headers.get("origin");
  // Non-browser authenticated API clients may omit Origin; browsers must match exactly.
  return origin === null || origin === expected;
};
