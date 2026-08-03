import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

const MAX_PAYLOAD = 750_000;

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const row = await env.DB.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(user.userId).first<{ payload: string; updated_at: string }>();
  return Response.json({ user: { email: user.email, name: user.displayName }, snapshot: row ? JSON.parse(row.payload) : null, updatedAt: row?.updated_at ?? null });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const body = await request.json();
  const payload = JSON.stringify(body);
  if (payload.length > MAX_PAYLOAD) return Response.json({ error: "Données trop volumineuses" }, { status: 413 });
  await env.DB.prepare("INSERT INTO user_snapshots (owner_id, owner_email, payload, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(owner_id) DO UPDATE SET owner_email = excluded.owner_email, payload = excluded.payload, updated_at = CURRENT_TIMESTAMP").bind(user.userId, user.email, payload).run();
  return Response.json({ ok: true, updatedAt: new Date().toISOString() });
}
