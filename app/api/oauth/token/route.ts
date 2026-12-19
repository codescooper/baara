import { corsPreflight, openJson } from "../../../lib/assistant/http";
import { exchangeAuthorizationCode, publicOrigin, refreshTokens } from "../../../lib/assistant/oauth";
import { readBoundedBody } from "../../../lib/upload-guard";

export const runtime = "nodejs";

// Token endpoint: an authorization code (with its PKCE verifier) or a refresh token is
// exchanged for a one-hour access token and a new refresh token.
export async function POST(request: Request) {
  const bounded = await readBoundedBody(request, 20_000, 0);
  if (bounded.status !== "ok") return openJson({ error: "invalid_request", error_description: "Request body is missing or too large." }, { status: 400 });
  const text = new TextDecoder().decode(bounded.bytes);
  let form: URLSearchParams;
  if ((request.headers.get("content-type") || "").includes("application/json")) {
    try { form = new URLSearchParams(Object.entries(JSON.parse(text) as Record<string, unknown>).map(([key, value]) => [key, String(value ?? "")])); }
    catch { return openJson({ error: "invalid_request", error_description: "Body is not valid JSON." }, { status: 400 }); }
  } else form = new URLSearchParams(text);

  const grant = form.get("grant_type");
  const clientId = form.get("client_id") || "";
  const result = grant === "authorization_code"
    ? await exchangeAuthorizationCode({ code: form.get("code") || "", clientId, redirectUri: form.get("redirect_uri") || "", codeVerifier: form.get("code_verifier") || "", resource: form.get("resource") }, publicOrigin(request))
    : grant === "refresh_token"
      ? await refreshTokens({ refreshToken: form.get("refresh_token") || "", clientId })
      : { error: "unsupported_grant_type" as const, error_description: "Use authorization_code or refresh_token." };
  if ("error" in result) return openJson(result, { status: result.error === "invalid_client" ? 401 : 400 });
  return openJson(result, { headers: { Pragma: "no-cache" } });
}

export const OPTIONS = corsPreflight;
