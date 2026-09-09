import { env } from "cloudflare:workers";
import { getDb } from "../../../db";
import { userSnapshots } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";

const MAX_PAYLOAD = 750_000;

export async function GET() {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });

  try {
    const db = getDb();
    const row = await db
      .select()
      .from(userSnapshots)
      .where(eq(userSnapshots.ownerId, user.userId))
      .limit(1);

    if (!row.length)
      return Response.json(
        {
          user: { email: user.email, name: user.displayName, provider: user.authProvider, isAdmin: isAdminUserId(user.userId) },
          snapshot: null,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );

    return Response.json(
      {
        user: { email: user.email, name: user.displayName, provider: user.authProvider, isAdmin: isAdminUserId(user.userId) },
        snapshot: JSON.parse(row[0].payload),
        updatedAt: row[0].updatedAt,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    // Fallback to raw SQL if Drizzle fails
    const row = await env.DB.prepare(
      "SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?"
    )
      .bind(user.userId)
      .first<{ payload: string; updated_at: string }>();
    return Response.json(
      {
        user: { email: user.email, name: user.displayName, provider: user.authProvider },
        snapshot: row ? JSON.parse(row.payload) : null,
        updatedAt: row?.updated_at ?? null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }
  const payload = JSON.stringify(body);

  if (payload.length > MAX_PAYLOAD)
    return Response.json(
      { error: "Données trop volumineuses" },
      { status: 413 }
    );

  // Validate essential structure
  if (!body || typeof body !== "object" || Array.isArray(body))
    return Response.json({ error: "Données invalides" }, { status: 400 });

  try {
    const db = getDb();
    const existing = await db
      .select()
      .from(userSnapshots)
      .where(eq(userSnapshots.ownerId, user.userId))
      .limit(1);

    if (existing.length) {
      await db
        .update(userSnapshots)
        .set({
          ownerEmail: user.email,
          payload,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(userSnapshots.ownerId, user.userId));
    } else {
      await db.insert(userSnapshots).values({
        ownerId: user.userId,
        ownerEmail: user.email,
        payload,
      });
    }
  } catch {
    // Fallback to raw SQL
    await env.DB.prepare(
      "INSERT INTO user_snapshots (owner_id, owner_email, payload, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(owner_id) DO UPDATE SET owner_email = excluded.owner_email, payload = excluded.payload, updated_at = CURRENT_TIMESTAMP"
    )
      .bind(user.userId, user.email, payload)
      .run();
  }

  return Response.json({ ok: true, updatedAt: new Date().toISOString() });
}
