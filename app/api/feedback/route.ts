import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

const OWNER_EMAIL = "codescooper@gmail.com";

const VALID_STATUSES = new Set(["new", "reviewing", "resolved"]);

function isOwner(email: string): boolean {
  return email.toLowerCase() === OWNER_EMAIL;
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isOwner(user.email))
    return Response.json({ error: "Accès réservé" }, { status: 403 });

  const [feedback, shops, events] = await env.DB.batch([
    env.DB.prepare(
      "SELECT id, owner_email, category, message, status, created_at FROM pilot_feedback ORDER BY id DESC LIMIT 100"
    ),
    env.DB.prepare("SELECT COUNT(*) AS total FROM user_snapshots"),
    env.DB.prepare(
      "SELECT COUNT(*) AS total, COUNT(DISTINCT owner_id) AS active_users FROM transaction_events WHERE created_at >= datetime('now','-7 days')"
    ),
  ]);

  return Response.json(
    {
      feedback: feedback.results,
      shops: Number((shops.results[0] as { total?: number })?.total || 0),
      events: Number((events.results[0] as { total?: number })?.total || 0),
      activeUsers: Number(
        (events.results[0] as { active_users?: number })?.active_users || 0
      ),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });

  let body: { category?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }

  const category =
    typeof body.category === "string" ? body.category.trim().slice(0, 40) : "";
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";

  if (!category || !message || message.length < 10)
    return Response.json(
      { error: "Décrivez le problème en quelques mots" },
      { status: 400 }
    );

  await env.DB.prepare(
    "INSERT INTO pilot_feedback(owner_id, owner_email, category, message, status, created_at) VALUES(?, ?, ?, ?, 'new', CURRENT_TIMESTAMP)"
  )
    .bind(user.userId, user.email, category, message)
    .run();

  return Response.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isOwner(user.email))
    return Response.json({ error: "Accès réservé" }, { status: 403 });

  let body: { id?: unknown; status?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }

  if (
    !Number.isInteger(body.id) ||
    typeof body.status !== "string" ||
    !VALID_STATUSES.has(body.status)
  )
    return Response.json({ error: "Mise à jour invalide" }, { status: 400 });

  await env.DB.prepare("UPDATE pilot_feedback SET status=? WHERE id=?")
    .bind(body.status, body.id)
    .run();

  return Response.json({ ok: true });
}
