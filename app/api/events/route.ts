import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getShopAccess } from "../../lib/shop-access";
import { appendAccessAudit } from "../../lib/access-audit";
import type { ShopPermissions } from "../../types";

const ALLOWED_EVENTS = new Set([
  "sale",
  "expense",
  "expense_update",
  "expense_delete",
  "credit",
  "payment",
  "cancellation",
  "closure",
  "restore",
]);

function validateEventType(type: unknown): type is string {
  return typeof type === "string" && ALLOWED_EVENTS.has(type);
}

function validateLabel(label: unknown): label is string {
  return typeof label === "string" && label.trim().length > 0 && label.length <= 160;
}

function validateAmount(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount);
}

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (!access.permissions.viewDailyBalance)
    return Response.json({ error: "Ce profil ne peut pas consulter le journal." }, { status: 403 });

  const q = new URL(request.url)
    .searchParams.get("q")
    ?.trim()
    .slice(0, 80) || "";
  const like = `%${q}%`;

  const statement = q
    ? env.DB.prepare(
        "SELECT id, event_type, label, amount, reference, metadata, created_at FROM transaction_events WHERE owner_id=? AND (label LIKE ? OR reference LIKE ?) ORDER BY id DESC LIMIT 100"
      )
        .bind(access.ownerId, like, like)
    : env.DB.prepare(
        "SELECT id, event_type, label, amount, reference, metadata, created_at FROM transaction_events WHERE owner_id=? ORDER BY id DESC LIMIT 100"
      )
        .bind(access.ownerId);

  const result = await statement.all();
  return Response.json(
    { events: result.results },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);

  let body: {
    eventType?: unknown;
    label?: unknown;
    amount?: unknown;
    metadata?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }

  if (!validateEventType(body.eventType))
    return Response.json({ error: "Type d'événement invalide" }, { status: 400 });

  const requiredPermission: keyof ShopPermissions = body.eventType === "sale" ? "sell"
    : body.eventType.startsWith("expense") ? "manageExpenses"
      : body.eventType === "credit" || body.eventType === "payment" ? "manageCredits"
        : body.eventType === "cancellation" ? "cancelSales"
          : body.eventType === "closure" ? "closeDay"
            : "backupRestore";
  const allowed = body.eventType === "sale" ? access.permissions.sell
    : body.eventType.startsWith("expense") ? access.permissions.manageExpenses
      : body.eventType === "credit" || body.eventType === "payment" ? access.permissions.manageCredits
        : body.eventType === "cancellation" ? access.permissions.cancelSales
          : body.eventType === "closure" ? access.permissions.closeDay
            : body.eventType === "restore" ? access.permissions.backupRestore
              : false;
  if (!allowed) return Response.json({ error: "Ce profil n’est pas autorisé à enregistrer cette opération." }, { status: 403 });

  if (!validateLabel(body.label))
    return Response.json({ error: "Libellé invalide" }, { status: 400 });

  if (!validateAmount(body.amount))
    return Response.json({ error: "Montant invalide" }, { status: 400 });

  const reference = `BR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const label = String(body.label).trim().slice(0, 160);
  const amount = Math.round(body.amount);

  await env.DB.prepare(
    "INSERT INTO transaction_events(owner_id, owner_email, event_type, label, amount, reference, metadata, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)"
  )
    .bind(
      access.ownerId,
      user.email,
      body.eventType,
      label,
      amount,
      reference,
      JSON.stringify({ ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}), performedBy: user.email, role: access.role }).slice(0, 20000)
    )
    .run();

  if (access.memberId) {
    for (const grantId of access.activeGrantIds[requiredPermission] || []) {
      await appendAccessAudit({ ownerId: access.ownerId, memberId: access.memberId, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email, action: "temporary_privilege_used", permissionKey: requiredPermission, grantId, after: { eventType: body.eventType, reference }, reason: label });
    }
  }

  return Response.json({ ok: true, reference }, { status: 201 });
}
