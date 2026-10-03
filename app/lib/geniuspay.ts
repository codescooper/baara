const DEFAULT_BASE_URL = "https://geniuspay.ci/api/v1/merchant";

type CheckoutInput = {
  transactionId: string;
  ownerId: string;
  customerName: string;
  customerEmail: string;
  origin: string;
};

export type GeniusPayCheckout = {
  reference: string;
  checkoutUrl: string;
  status: string;
};

export function geniusPayConfigured() {
  return process.env.BAARA_PAYMENTS_ENABLED === "true" && Boolean(process.env.GENIUSPAY_API_KEY && process.env.GENIUSPAY_API_SECRET);
}

export async function createGeniusPayCheckout(input: CheckoutInput): Promise<GeniusPayCheckout> {
  if (!geniusPayConfigured()) throw new Error("GENIUSPAY_DISABLED");
  const apiKey = process.env.GENIUSPAY_API_KEY;
  const apiSecret = process.env.GENIUSPAY_API_SECRET;
  if (!apiKey || !apiSecret) throw new Error("GENIUSPAY_NOT_CONFIGURED");

  const response = await fetch(`${process.env.GENIUSPAY_BASE_URL || DEFAULT_BASE_URL}/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": apiKey, "X-API-Secret": apiSecret },
    body: JSON.stringify({
      amount: 10000,
      currency: "XOF",
      description: "Activation mensuelle BARAFOR Boutique",
      customer: { name: input.customerName, email: input.customerEmail },
      success_url: `${input.origin}/abonnement?paiement=succes`,
      error_url: `${input.origin}/abonnement?paiement=echec`,
      metadata: { baara_transaction_id: input.transactionId, owner_id: input.ownerId, plan: "boutique_monthly" },
    }),
  });
  let payload: { data?: { reference?: string; checkout_url?: string; payment_url?: string; status?: string }; message?: string } = {};
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new Error("GENIUSPAY_INVALID_RESPONSE");
  }
  if (!response.ok || !payload.data?.reference || !(payload.data.checkout_url || payload.data.payment_url)) {
    throw new Error(payload.message || "GENIUSPAY_CHECKOUT_FAILED");
  }
  return { reference: payload.data.reference, checkoutUrl: payload.data.checkout_url || payload.data.payment_url!, status: payload.data.status || "pending" };
}

export async function verifyGeniusPayWebhook(rawBody: string, signature: string, timestamp: string) {
  if (process.env.BAARA_PAYMENTS_ENABLED !== "true") return false;
  const secret = process.env.GENIUSPAY_WEBHOOK_SECRET;
  if (!secret || !signature || !timestamp) return false;
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
  const expected = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) mismatch |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return mismatch === 0;
}
