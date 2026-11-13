export function safeReturnPath(value: string | null | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/boutique";
  try {
    const url = new URL(value, "https://barafor.local");
    return url.origin === "https://barafor.local" ? `${url.pathname}${url.search}${url.hash}` : "/boutique";
  } catch {
    return "/boutique";
  }
}
