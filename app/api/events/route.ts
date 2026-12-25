import {legacyExpenseDraftId} from "../../../server/backdated-expense-id";
import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { appendAccessAudit } from "../../lib/access-audit";
import type { JournalEvent, ShopPermissions } from "../../types";
import { archivedSalesById } from "../../lib/sales-archive";

const ALLOWED_EVENTS = new Set([
  "sale", "expense", "expense_update", "expense_delete", "credit", "payment",
  "cancellation", "closure", "restore", "qr_print", "stock",
]);

const TEAM_ACTIONS: Record<string, { type: "team" | "access"; label: string }> = {
  member_created: { type: "team", label: "Sous-compte créé" },
  member_access_link_created: { type: "team", label: "Lien d’accès d’un membre créé" },
  member_suspended: { type: "team", label: "Membre suspendu" },
  member_reactivated: { type: "team", label: "Membre réactivé" },
  role_changed: { type: "team", label: "Profil d’un membre modifié" },
  permanent_permissions_changed: { type: "access", label: "Droits permanents modifiés" },
  temporary_permission_granted: { type: "access", label: "Droit temporaire accordé" },
  temporary_permission_denied: { type: "access", label: "Droit temporaire refusé" },
  temporary_permission_revoked: { type: "access", label: "Droit temporaire retiré" },
  temporary_privilege_used: { type: "access", label: "Droit temporaire utilisé" },
  assistant_connected: { type: "access", label: "Assistant relié à la boutique" },
  assistant_disconnected: { type: "access", label: "Assistant déconnecté" },
};

type TransactionRow = {
  id: number; event_type: JournalEvent["event_type"]; label: string; amount: number;
  reference: string; metadata: string | null; created_at: string; actor_email: string;
  actor_name: string | null; expense_occurred_on: string | null; expense_recorded_at: string | null; expense_currency: string | null;
};

type AuditRow = {
  id: string; action: string; permission_key: string | null; reason: string | null;
  actor_email: string; created_at: string; actor_name: string | null;
};

type StoredSale = {
  id: string; total: number; cancelled?: boolean;
  items: Array<{ qty: number; cost?: number }>;
};

function parseObject(value: string | null): Record<string, unknown> {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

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
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.viewDailyBalance)
    return Response.json({ error: "Ce profil ne peut pas consulter le journal." }, { status: 403 });

  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80).toLocaleLowerCase("fr") || "";
  const transactions = await env.DB.prepare(
    "SELECT t.id, t.event_type, t.label, t.amount, t.reference, t.metadata, t.created_at, t.owner_email AS actor_email, u.name AS actor_name, d.occurred_on AS expense_occurred_on, d.recorded_at AS expense_recorded_at, d.currency AS expense_currency FROM transaction_events t LEFT JOIN local_users u ON lower(u.email)=lower(t.owner_email) LEFT JOIN backdated_expenses d ON t.owner_id=d.owner_id AND t.reference=('backdated-expense:'||d.id) AND d.status='approved' WHERE t.owner_id=? ORDER BY t.id DESC LIMIT 200",
  ).bind(access.ownerId).all<TransactionRow>();

  let sales = new Map<string, StoredSale>();
  if (access.permissions.viewSensitiveFinance) {
    // Costs come from the sales history, which keeps every sale (the shop copy only keeps recent ones).
    const saleIds = transactions.results.filter((row) => row.event_type === "sale").map((row) => {
      const raw = parseObject(row.metadata);
      return typeof raw.saleId === "string" ? raw.saleId : row.label.startsWith("Vente ") ? row.label.slice(6) : "";
    }).filter(Boolean);
    sales = await archivedSalesById<StoredSale>(access.ownerId, saleIds);
  }

  const events: JournalEvent[] = transactions.results.map((row) => {
    const raw = parseObject(row.metadata);
    const saleId = typeof raw.saleId === "string" ? raw.saleId : row.label.startsWith("Vente ") ? row.label.slice(6) : "";
    const sale = row.event_type === "sale" ? sales.get(saleId) : undefined;
    const purchaseCost = sale ? Math.round(sale.items.reduce((sum, item) => sum + Math.max(0, Number(item.cost) || 0) * Math.max(0, Number(item.qty) || 0), 0)) : null;
    const role = typeof raw.role === "string" ? raw.role : undefined;
    return {
      id: row.id,
      event_type: row.event_type,
      label: row.label,
      amount: sale ? Math.round(sale.total) : row.amount,
      reference: row.reference,
      created_at: row.created_at,
      metadata: {
        ...(row.expense_occurred_on && row.expense_recorded_at && row.expense_currency ? {expenseOccurredOn:row.expense_occurred_on,expenseRecordedAt:row.expense_recorded_at,expenseCurrency:row.expense_currency} : {}),
        actorEmail: row.actor_email,
        actorName: row.actor_name || row.actor_email,
        actorRole: role,
        method: typeof raw.method === "string" ? raw.method : undefined,
        ...(typeof raw.assistant === "string" && raw.assistant ? { assistant: raw.assistant.slice(0, 80) } : {}),
        ...(row.event_type === "sale" && !sale ? { saleUnconfirmed: true } : {}),
        ...(access.permissions.viewSensitiveFinance && row.event_type === "sale" ? {
          purchaseCost,
          saleAmount: Math.round(sale?.total ?? row.amount),
          grossProfit: purchaseCost === null ? null : Math.round((sale?.total ?? row.amount) - purchaseCost),
        } : {}),
      },
    };
  });

  if (access.permissions.viewSensitiveFinance) {
    const audits = await env.DB.prepare(
      "SELECT a.id, a.action, a.permission_key, a.reason, a.actor_email, a.created_at, u.name AS actor_name FROM access_audit_events a LEFT JOIN local_users u ON u.id=a.actor_user_id WHERE a.owner_id=? ORDER BY a.created_at DESC LIMIT 300",
    ).bind(access.ownerId).all<AuditRow>();
    for (const row of audits.results) {
      const mapped = row.action === "stock_adjusted" ? { type: "stock" as const, label: "Stock ajusté" }
        : row.action === "catalog_updated" ? { type: "catalog" as const, label: "Catalogue modifié" }
          : row.action === "qr_updated" ? { type: "qr" as const, label: "QR produit modifié" }
            : TEAM_ACTIONS[row.action];
      if (!mapped) continue;
      events.push({
        id: `audit-${row.id}`, event_type: mapped.type, label: row.reason || mapped.label,
        amount: 0, reference: `AUD-${row.id.slice(0, 8).toUpperCase()}`, created_at: row.created_at,
        metadata: { actorEmail: row.actor_email, actorName: row.actor_name || row.actor_email, detail: row.permission_key || undefined },
      });
    }
  }

  const filtered = events
    .filter((event) => !q || [event.label, event.reference, event.metadata?.actorName, event.metadata?.actorEmail].some((value) => value?.toLocaleLowerCase("fr").includes(q)))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 200);
  return Response.json({ events: filtered }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (request.headers.get("x-barafor-shop") !== access.ownerId) return Response.json({ error: "La boutique active a changé. Rechargez la page.", code: "shop_scope_changed" }, { status: 412 });
  let body: { eventType?: unknown; label?: unknown; amount?: unknown; metadata?: unknown; clientRef?: unknown; occurredAt?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "JSON invalide" }, { status: 400 }); }
  if (!validateEventType(body.eventType)) return Response.json({ error: "Type d'événement invalide" }, { status: 400 });

  const requiredPermission: keyof ShopPermissions = body.eventType === "sale" ? "sell"
    : body.eventType.startsWith("expense") ? "manageExpenses"
      : body.eventType === "credit" || body.eventType === "payment" ? "manageCredits"
        : body.eventType === "cancellation" ? "cancelSales"
          : body.eventType === "closure" ? "closeDay"
            : body.eventType === "qr_print" ? "manageQr"
              : body.eventType === "stock" ? "adjustStock" : "backupRestore";
  const allowed = body.eventType === "sale" ? access.permissions.sell
    : body.eventType.startsWith("expense") ? access.permissions.manageExpenses
      : body.eventType === "credit" || body.eventType === "payment" ? access.permissions.manageCredits
        : body.eventType === "cancellation" ? access.permissions.cancelSales
          : body.eventType === "closure" ? access.permissions.closeDay
            : body.eventType === "qr_print" ? access.permissions.manageQr
              : body.eventType === "stock" ? access.permissions.adjustStock
              : body.eventType === "restore" ? access.permissions.backupRestore : false;
  if (!allowed) return Response.json({ error: "Ce profil n’est pas autorisé à enregistrer cette opération." }, { status: 403 });
  if (!validateLabel(body.label)) return Response.json({ error: "Libellé invalide" }, { status: 400 });
  if (!validateAmount(body.amount)) return Response.json({ error: "Montant invalide" }, { status: 400 });

  const metadata = body.metadata && typeof body.metadata === "object" ? body.metadata : {};
  const expenseId = "expenseId" in metadata ? metadata.expenseId : undefined;
  if (body.eventType.startsWith("expense") && typeof expenseId === "number" && Number.isSafeInteger(expenseId)) {
    const recovered = await env.DB.prepare("SELECT id FROM backdated_expenses WHERE id=? AND owner_id=?")
      .bind(legacyExpenseDraftId(access.ownerId, expenseId), access.ownerId).first();
    if (recovered) return Response.json({ok:true, discarded:true}, {status:200});
  }

  // A "sale" line is tied to one sale id, once (AUDIT P1-9): its label is fixed, a replay
  // returns the first line, and its amount comes from the archived sale when there is one.
  // The journal flags a line whose sale never reached the server.
  let amount = Math.round(body.amount);
  let label = String(body.label).trim().slice(0, 160);
  if (body.eventType === "sale") {
    const saleId = "saleId" in metadata ? metadata.saleId : undefined;
    if (typeof saleId !== "string" || !/^[A-Za-z0-9-]{3,80}$/.test(saleId)) return Response.json({ error: "Vente inconnue" }, { status: 400 });
    const existing = await env.DB.prepare("SELECT reference FROM transaction_events WHERE owner_id = ? AND event_type = 'sale' AND json_extract(metadata, '$.saleId') = ? LIMIT 1")
      .bind(access.ownerId, saleId).first<{ reference: string }>();
    if (existing) return Response.json({ ok: true, reference: existing.reference }, { status: 200 });
    const archived = (await archivedSalesById<StoredSale>(access.ownerId, [saleId])).get(saleId);
    if (archived && typeof archived.total === "number") amount = Math.round(archived.total);
    label = `Vente ${saleId}`;
  }
  // Replay protection (AUDIT P1-12): the phone names each operation once; a replay after
  // a lost answer returns the first line instead of writing a duplicate.
  const clientRef = typeof body.clientRef === "string" && /^[0-9a-f-]{36}$/i.test((body.clientRef as string)) ? (body.clientRef as string) : null;
  if (clientRef) {
    const replay = await env.DB.prepare("SELECT reference FROM transaction_events WHERE owner_id = ? AND client_ref = ? LIMIT 1").bind(access.ownerId, clientRef).first<{ reference: string }>();
    if (replay) return Response.json({ ok: true, reference: replay.reference }, { status: 200 });
  }
  const reference = `BR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  // The operation's own time, not the time the queue was sent: kept when it is plausible
  // (within the last 30 days, not in the future), otherwise the server time.
  const claimed = Date.parse(String(body.occurredAt ?? ""));
  const at = Number.isFinite(claimed) && claimed <= Date.now() + 5 * 60_000 && claimed >= Date.now() - 30 * 86_400_000 ? new Date(claimed) : new Date();
  const createdAt = at.toISOString().slice(0, 19).replace("T", " ");
  const inserted = await env.DB.prepare("INSERT OR IGNORE INTO transaction_events(owner_id, owner_email, event_type, label, amount, reference, metadata, created_at, client_ref) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(access.ownerId, user.email, body.eventType, label, amount, reference,
      JSON.stringify({ ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}), performedBy: user.email, role: access.role }).slice(0, 20000), createdAt, clientRef).run();
  if (clientRef && !inserted.meta?.changes) {
    const replay = await env.DB.prepare("SELECT reference FROM transaction_events WHERE owner_id = ? AND client_ref = ? LIMIT 1").bind(access.ownerId, clientRef).first<{ reference: string }>();
    if (replay) return Response.json({ ok: true, reference: replay.reference }, { status: 200 });
  }

  if (access.memberId) {
    for (const grantId of access.activeGrantIds[requiredPermission] || []) {
      await appendAccessAudit({ ownerId: access.ownerId, memberId: access.memberId, subjectUserId: user.userId, actorUserId: user.userId, actorEmail: user.email, action: "temporary_privilege_used", permissionKey: requiredPermission, grantId, after: { eventType: body.eventType, reference }, reason: label });
    }
  }
  return Response.json({ ok: true, reference }, { status: 201 });
}
