import { corsPreflight, openJson } from "../../../lib/assistant/http";
import { publicOrigin, SCOPES } from "../../../lib/assistant/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// OAuth authorization server metadata (RFC 8414). BARAFOR is its own authorization server:
// authorization code with PKCE S256 only, public clients, dynamic client registration.
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  return openJson({
    issuer: origin,
    authorization_endpoint: `${origin}/assistant/autoriser`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: SCOPES,
    service_documentation: `${origin}/assistant`,
  });
}

export const OPTIONS = corsPreflight;
