import { hashSessionToken, randomHex } from "./auth-crypto";

export const normalizeInviteCode = (value: string) => value.trim().toUpperCase();

export const createInviteCode = () => {
  const raw = randomHex(6).toUpperCase();
  return `BARAFOR-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
};

export const hashInviteCode = (value: string) =>
  hashSessionToken(normalizeInviteCode(value));

export const betaInvitesRequired = () =>
  process.env.BAARA_BETA_INVITES_REQUIRED === "true";

export async function getBootstrapAdmin(email: string, inviteCode: string) {
  const bootstrapEmail = (process.env.BAARA_BOOTSTRAP_ADMIN_EMAIL || "").trim().toLowerCase();
  const bootstrapCode = process.env.BAARA_BOOTSTRAP_INVITE_CODE || "";
  const bootstrapUserId = (process.env.BAARA_BOOTSTRAP_ADMIN_USER_ID || "").trim();
  if (!bootstrapEmail || !bootstrapCode || !bootstrapUserId || email !== bootstrapEmail)
    return null;

  const [providedHash, expectedHash] = await Promise.all([
    hashInviteCode(inviteCode),
    hashInviteCode(bootstrapCode),
  ]);
  return providedHash === expectedHash ? { userId: bootstrapUserId } : null;
}
