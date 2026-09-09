import { env } from "cloudflare:workers";
import { verifyGeniusPayWebhook } from "../../../lib/geniuspay";

type WebhookPayload = { id?: string; event?: string; data?: { reference?: string; status?: string; metadata?: { baara_transaction_id?: string; owner_id?: string } } };

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-webhook-signature") || "";
  const timestamp = request.headers.get("x-webhook-timestamp") || "";
  if (!(await verifyGeniusPayWebhook(rawBody, signature, timestamp))) return Response.json({ error: "Signature invalide" }, { status: 401 });

  let payload: WebhookPayload;
  try { payload = JSON.parse(rawBody) as WebhookPayload; } catch { return Response.json({ error: "JSON invalide" }, { status: 400 }); }
  const deliveryId = request.headers.get("x-webhook-delivery") || payload.id;
  const eventType = payload.event || request.headers.get("x-webhook-event") || "unknown";
  const transactionId = payload.data?.metadata?.baara_transaction_id;
  const ownerId = payload.data?.metadata?.owner_id;
  if (!deliveryId) return Response.json({ error: "Livraison sans identifiant" }, { status: 400 });

  const inserted = await env.DB.prepare("INSERT OR IGNORE INTO payment_webhook_events(delivery_id, event_type, provider_reference, received_at) VALUES(?, ?, ?, CURRENT_TIMESTAMP)").bind(deliveryId, eventType, payload.data?.reference || null).run() as { meta?: { changes?: number } };
  if (!inserted.meta?.changes) return Response.json({ ok: true, duplicate: true });
  if (transactionId && ownerId) {
    const status = eventType === "payment.success" ? "completed" : eventType.replace("payment.", "");
    await env.DB.prepare("UPDATE payment_transactions SET status = ?, provider_reference = COALESCE(provider_reference, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?").bind(status, payload.data?.reference || null, transactionId, ownerId).run();
    if (eventType === "payment.success") {
      const end = new Date(); end.setUTCMonth(end.getUTCMonth() + 1);
      await env.DB.prepare("UPDATE subscriptions SET status = 'active', current_period_end = ?, updated_at = CURRENT_TIMESTAMP WHERE owner_id = ?").bind(end.toISOString(), ownerId).run();
    }
  }
  return Response.json({ ok: true });
}
