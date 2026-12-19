import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { appendAccessAudit } from "../../lib/access-audit";
import { listConnections, revokeConnection } from "../../lib/assistant/oauth";
import { isSameOrigin } from "../../lib/local-auth";

export const runtime = "nodejs";

const privateJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

// « Assistants connectés » : what is linked to this account's shops, and the way to cut it.
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Authentification requise" }, 401);
  return privateJson({ connections: await listConnections(user.userId) });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return privateJson({ error: "Authentification requise" }, 401);
  if (!isSameOrigin(request)) return privateJson({ error: "Requête refusée" }, 403);
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return privateJson({ error: "Connexion inconnue" }, 400);
  const row = await env.DB.prepare("SELECT shop_id, client_name FROM assistant_connections WHERE id = ?").bind(id).first<{ shop_id: string; client_name: string }>();
  if (!row || !(await revokeConnection(user.userId, id))) return privateJson({ error: "Connexion inconnue ou déjà coupée" }, 404);
  await appendAccessAudit({
    ownerId: row.shop_id, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email, action: "assistant_disconnected",
    reason: `Assistant ${row.client_name} déconnecté`, metadata: { connectionId: id, actorName: user.displayName },
  });
  return privateJson({ ok: true });
}
