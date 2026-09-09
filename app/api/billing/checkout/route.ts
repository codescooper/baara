import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { createGeniusPayCheckout, geniusPayConfigured } from "../../../lib/geniuspay";
import { isSameOrigin } from "../../../lib/local-auth";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  if (!geniusPayConfigured()) return Response.json({ error: "GeniusPay n’est pas encore configuré.", code: "not_configured" }, { status: 503 });

  const transactionId = crypto.randomUUID();
  await env.DB.prepare("INSERT OR IGNORE INTO subscriptions(owner_id, plan, status, monthly_amount, currency, provider, updated_at) VALUES(?, 'boutique', 'pending', 10000, 'XOF', 'geniuspay', CURRENT_TIMESTAMP)").bind(user.userId).run();
  await env.DB.prepare("INSERT INTO payment_transactions(id, owner_id, provider, purpose, amount, currency, status, created_at, updated_at) VALUES(?, ?, 'geniuspay', 'subscription', 10000, 'XOF', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(transactionId, user.userId).run();

  try {
    const checkout = await createGeniusPayCheckout({ transactionId, ownerId: user.userId, customerName: user.displayName, customerEmail: user.email, origin: new URL(request.url).origin });
    await env.DB.prepare("UPDATE payment_transactions SET provider_reference = ?, checkout_url = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?").bind(checkout.reference, checkout.checkoutUrl, checkout.status, transactionId, user.userId).run();
    return Response.json({ checkoutUrl: checkout.checkoutUrl });
  } catch (error) {
    await env.DB.prepare("UPDATE payment_transactions SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?").bind(transactionId, user.userId).run();
    return Response.json({ error: error instanceof Error && error.message !== "GENIUSPAY_CHECKOUT_FAILED" ? error.message : "Impossible de démarrer le paiement." }, { status: 502 });
  }
}
