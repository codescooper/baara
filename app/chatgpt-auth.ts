import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getLocalSessionUser, readSessionToken } from "./lib/local-auth";
import { actingIdentity } from "./lib/assistant/acting-identity";

export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
  authProvider: "chatgpt" | "local";
};

const SIGN_IN_PATH = "/signin-with-chatgpt";
const SIGN_OUT_PATH = "/signout-with-chatgpt";
const CALLBACK_PATH = "/callback";

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  // A connected assistant (MCP) acts for the account that authorized it.
  const acting = actingIdentity();
  if (acting) return acting.user;
  const cookieStore = await cookies();
  const token = readSessionToken(cookieStore);
  if (token) {
    const localUser = await getLocalSessionUser(token);
    if (localUser) {
      return {
        userId: localUser.id,
        displayName: localUser.name,
        email: localUser.email,
        fullName: localUser.name,
        authProvider: "local",
      };
    }
  }

  if (process.env.BAARA_ALLOW_PLATFORM_AUTH !== "true") return null;
  // Public VPS has no trusted platform identity proxy. Even an accidentally
  // enabled setting must never turn request headers into an authenticated user.
  return null;
}

export async function requireChatGPTUser(
  returnTo: string,
): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;

  redirect(`/connexion?return_to=${encodeURIComponent(safeRelativeReturnPath(returnTo))}`);
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_IN_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_OUT_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/";

  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local") return "/";
  if (isReservedAuthPath(url.pathname)) return "/";

  return `${url.pathname}${url.search}${url.hash}`;
}

function isReservedAuthPath(pathname: string): boolean {
  return (
    pathname === SIGN_IN_PATH ||
    pathname === SIGN_OUT_PATH ||
    pathname === CALLBACK_PATH
  );
}
