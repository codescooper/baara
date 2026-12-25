import { corsPreflight, openJson } from "../../../lib/assistant/http";
import { mcpResource, publicOrigin, SCOPES } from "../../../lib/assistant/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// OAuth protected resource metadata (RFC 9728): tells an assistant which server issues the
// tokens for the BARAFOR MCP endpoint. Answered at the root and at the path-suffixed address
// (/.well-known/oauth-protected-resource/api/mcp), as assistants try both.
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  return openJson({
    resource: mcpResource(origin),
    authorization_servers: [origin],
    scopes_supported: SCOPES,
    bearer_methods_supported: ["header"],
    resource_name: "BARAFOR",
  });
}

export const OPTIONS = corsPreflight;
