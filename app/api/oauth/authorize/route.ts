import { getChatGPTUser } from "../../../chatgpt-auth";
import { appendAccessAudit } from "../../../lib/access-audit";
import { createAuthorizationCode, parseAuthorizationRequest, publicOrigin } from "../../../lib/assistant/oauth";
import { connectableShops } from "../../../lib/assistant/shops";
import { isSameOrigin } from "../../../lib/local-auth";

export const runtime = "nodejs";

const privateJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

// The person's answer on the consent screen (/assistant/autoriser). Called by that page
// only: signed-in session, same origin. Returns the address to send the browser back to;
// the page navigates there itself.
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Votre session a expiré. Reconnectez-vous puis relancez la connexion depuis votre assistant." }, 401);
  if (!isSameOrigin(request) || request.headers.get("origin") === null) return privateJson({ error: "Requête refusée" }, 403);
  let body: { query?: unknown; shopId?: unknown; access?: unknown; decision?: unknown };
  try { body = await request.json(); } catch { return privateJson({ error: "Demande illisible" }, 400); }
  const parsed = await parseAuthorizationRequest(new URLSearchParams(typeof body.query === "string" ? body.query.slice(0, 4000) : ""), publicOrigin(request));
  if ("refusal" in parsed) return privateJson({ error: parsed.refusal }, 400);

  const back = new URL(parsed.redirectUri);
  if (parsed.state) back.searchParams.set("state", parsed.state);
  if (body.decision !== "allow") {
    back.searchParams.set("error", "access_denied");
    return privateJson({ redirect: back.toString() });
  }
  const shop = (await connectableShops(user)).find((entry) => entry.id === body.shopId);
  if (!shop) return privateJson({ error: "Choisissez une boutique à laquelle vous avez accès." }, 400);
  const scope = body.access === "write" ? "write" : "read";
  const code = await createAuthorizationCode({ request: parsed, userId: user.userId, shopId: shop.id, scope });
  await appendAccessAudit({
    ownerId: shop.id, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email, action: "assistant_connected",
    reason: `Assistant ${parsed.client.clientName} relié · ${scope === "write" ? "lecture et écriture" : "lecture seule"}`,
    metadata: { clientId: parsed.client.clientId, scope, actorName: user.displayName },
  });
  back.searchParams.set("code", code);
  return privateJson({ redirect: back.toString() });
}
