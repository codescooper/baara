export function isAdminUserId(userId: string): boolean {
  const allowed = (process.env.BAARA_ADMIN_USER_IDS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);
  return allowed.includes(userId);
}
