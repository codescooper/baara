// Where to send someone after signing in. Only a path of this site is accepted:
// "//evil.com", "/\evil.com" or a path hiding a tab or line break would be read by the
// browser as another site (AUDIT P1-7), so anything unusual falls back to the shop.
export function safeReturnPath(value: string | null | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return "/boutique";
  try {
    const url = new URL(value, "https://barafor.local");
    return url.origin === "https://barafor.local" ? `${url.pathname}${url.search}${url.hash}` : "/boutique";
  } catch {
    return "/boutique";
  }
}
