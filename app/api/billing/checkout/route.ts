import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { createGeniusPayCheckout, geniusPayConfigured } from "../../../lib/geniuspay";
import { isSameOrigin } from "../../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../../lib/shop-access";

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageSubscription) return Response.json({ error: "Seul le propriétaire peut gérer l’abonnement." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  if (!geniusPayConfigured()) return Response.json({ error: "GeniusPay n’est pas encore configuré.", code: "not_configured" }, { status: 503 });

  const transactionId = crypto.randomUUID();
  await env.DB.prepare("INSERT OR IGNORE INTO subscriptions(owner_id, plan, status, monthly_amount, currency, provider, updated_at) VALUES(?, 'boutique', 'pending', 10000, 'XOF', 'geniuspay', CURRENT_TIMESTAMP)").bind(access.ownerId).run();
  await env.DB.prepare("INSERT INTO payment_transactions(id, owner_id, provider, purpose, amount, currency, status, created_at, updated_at) VALUES(?, ?, 'geniuspay', 'subscription', 10000, 'XOF', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").bind(transactionId, access.ownerId).run();

  try {
    // Behind the VPS reverse proxy, request.url may expose Next's internal
    // localhost origin. The operator-configured public origin is the only safe
    // callback target (and is already validated by isSameOrigin above).
    const origin = new URL(process.env.BAARA_PUBLIC_ORIGIN || request.url).origin;
    const checkout = await createGeniusPayCheckout({ transactionId, ownerId: access.ownerId, customerName: user.displayName, customerEmail: access.ownerEmail, origin });
    await env.DB.prepare("UPDATE payment_transactions SET provider_reference = ?, checkout_url = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?").bind(checkout.reference, checkout.checkoutUrl, checkout.status, transactionId, access.ownerId).run();
    return Response.json({ checkoutUrl: checkout.checkoutUrl });
  } catch {
    await env.DB.prepare("UPDATE payment_transactions SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND owner_id = ?").bind(transactionId, access.ownerId).run();
    return Response.json({ error: "Impossible de démarrer le paiement. Réessayez dans un instant." }, { status: 502 });
  }
}
