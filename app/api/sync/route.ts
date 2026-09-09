import { env } from "cloudflare:workers";
import { getDb } from "../../../db";
import { userSnapshots } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";

const MAX_PAYLOAD = 750_000;

type PublicProduct = { id: number; name: string; price: number; unit: string; qrId: string };
type PublicShop = { name: string; currency: string };

async function syncQrCatalog(ownerId: string, body: unknown) {
  const state = body as { shop?: PublicShop; products?: PublicProduct[] };
  if (!state.shop || !Array.isArray(state.products)) return;
  const products = state.products.filter((product) =>
    Number.isInteger(product.id) && typeof product.name === "string" && typeof product.price === "number" &&
    typeof product.unit === "string" && typeof product.qrId === "string" && /^[0-9a-f-]{20,64}$/i.test(product.qrId),
  ).slice(0, 500);

  await env.DB.prepare("UPDATE product_qr_catalog SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ?").bind(ownerId).run();
  for (let offset = 0; offset < products.length; offset += 80) {
    await env.DB.batch(products.slice(offset, offset + 80).map((product) => env.DB.prepare(
      "INSERT INTO product_qr_catalog(qr_id, owner_id, product_id, product_name, shop_name, price, currency, unit, active, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP) ON CONFLICT(qr_id) DO UPDATE SET product_name=excluded.product_name, shop_name=excluded.shop_name, price=excluded.price, currency=excluded.currency, unit=excluded.unit, active=1, updated_at=CURRENT_TIMESTAMP WHERE product_qr_catalog.owner_id=excluded.owner_id",
    ).bind(product.qrId, ownerId, product.id, product.name.slice(0, 160), state.shop!.name.slice(0, 160), Math.max(0, Math.round(product.price)), state.shop!.currency.slice(0, 12), product.unit.slice(0, 40))));
  }
}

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

  await syncQrCatalog(user.userId, body);

  return Response.json({ ok: true, updatedAt: new Date().toISOString() });
}
