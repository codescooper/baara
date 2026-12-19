import { corsPreflight, openJson } from "../../../lib/assistant/http";
import { registerClient } from "../../../lib/assistant/oauth";
import { readBoundedBody } from "../../../lib/upload-guard";

export const runtime = "nodejs";

// Dynamic client registration (RFC 7591): an assistant announces its name and the
// addresses it may be sent back to. It gets an identifier, no secret: PKCE protects the
// exchange, and nothing is granted until a person approves the connection in BARAFOR.
export async function POST(request: Request) {
  const bounded = await readBoundedBody(request, 20_000, 0);
  if (bounded.status !== "ok") return openJson({ error: "invalid_client_metadata", error_description: "Request body is missing or too large." }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bounded.bytes)) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch { return openJson({ error: "invalid_client_metadata", error_description: "Body must be a JSON object." }, { status: 400 }); }
  const client = await registerClient(body);
  if ("error" in client) return openJson({ error: client.error, error_description: client.description }, { status: 400 });
  return openJson({
    client_id: client.clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: client.clientName,
    redirect_uris: client.redirectUris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }, { status: 201 });
}

export const OPTIONS = corsPreflight;
