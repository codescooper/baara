import { env } from "../../../../server/runtime.ts";
import { verifyGeniusPayWebhook } from "../../../lib/geniuspay";

type WebhookPayload = { id?: string; event?: string; data?: { reference?: string; status?: string; metadata?: { baara_transaction_id?: string; owner_id?: string } } };

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature") || "";
  const timestamp = request.headers.get("x-webhook-timestamp") || "";
  if (!(await verifyGeniusPayWebhook(rawBody, signature, timestamp))) return Response.json({ error: "Signature invalide" }, { status: 401 });

  const expectedEnvironment = process.env.GENIUSPAY_ENVIRONMENT || "sandbox";
  const webhookEnvironment = request.headers.get("x-webhook-environment") || "";
  if (webhookEnvironment !== expectedEnvironment)
    return Response.json({ error: "Environnement GeniusPay incorrect" }, { status: 400 });

  let payload: WebhookPayload;
  try { payload = JSON.parse(rawBody) as WebhookPayload; } catch { return Response.json({ error: "JSON invalide" }, { status: 400 }); }
  // Deduplicate on the signed event id first: the delivery header is not covered by the signature.
  const deliveryId = payload.id || request.headers.get("x-webhook-delivery");
  const eventType = payload.event || request.headers.get("x-webhook-event") || "unknown";
  const transactionId = payload.data?.metadata?.baara_transaction_id;
  const ownerId = payload.data?.metadata?.owner_id;
  if (!deliveryId) return Response.json({ error: "Livraison sans identifiant" }, { status: 400 });

  const existing = await env.DB.prepare("SELECT delivery_id FROM payment_webhook_events WHERE delivery_id = ? LIMIT 1").bind(deliveryId).first();
  if (existing) return Response.json({ ok: true, duplicate: true });
  if (transactionId && ownerId) {
    const transaction = await env.DB.prepare("SELECT id FROM payment_transactions WHERE id = ? AND owner_id = ? AND amount = 10000 AND currency = 'XOF' LIMIT 1").bind(transactionId, ownerId).first<{ id: string }>();
    if (!transaction) return Response.json({ error: "Transaction inconnue" }, { status: 400 });
    const status = eventType === "payment.success" ? "completed" : eventType.replace("payment.", "");
    const operations = [
      env.DB.prepare("INSERT INTO payment_webhook_events(delivery_id, event_type, provider_reference, received_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(deliveryId, eventType, payload.data?.reference || null),
    ];
    if (eventType === "payment.success") {
      operations.push(env.DB.prepare("UPDATE subscriptions SET status = 'active', current_period_end = datetime(CASE WHEN current_period_end > CURRENT_TIMESTAMP THEN current_period_end ELSE CURRENT_TIMESTAMP END, '+1 month'), updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND EXISTS (SELECT 1 FROM payment_transactions WHERE id = ? AND owner_id = ? AND status <> 'completed')").bind(ownerId, transactionId, ownerId));
    }
    // A paid transaction never goes back: a late "pending" or "failed" must not reopen it
    // and let a second "success" add another month.
    operations.push(env.DB.prepare("UPDATE payment_transactions SET status = ?, provider_reference = COALESCE(provider_reference, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ? AND status <> 'completed'").bind(status, payload.data?.reference || null, transactionId, ownerId));
    try {
      await env.DB.batch(operations);
    } catch {
      const duplicate = await env.DB.prepare("SELECT delivery_id FROM payment_webhook_events WHERE delivery_id = ? LIMIT 1").bind(deliveryId).first();
      if (duplicate) return Response.json({ ok: true, duplicate: true });
      return Response.json({ error: "Traitement temporairement indisponible" }, { status: 500 });
    }
  } else {
    await env.DB.prepare("INSERT INTO payment_webhook_events(delivery_id, event_type, provider_reference, received_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(deliveryId, eventType, payload.data?.reference || null).run();
  }
  return Response.json({ ok: true });
}
