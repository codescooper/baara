import { createHmac } from "node:crypto";
import { createServer } from "node:http";

const port = 3199;
const webhookSecret = "e2e-webhook-secret";
const checkouts = new Map();
let sequence = 0;

const readBody = (request) => new Promise((resolve, reject) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  request.on("error", reject);
});

const send = (response, status, body, type = "application/json; charset=utf-8") => {
  response.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  response.end(body);
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && url.pathname === "/health") {
    return send(response, 200, JSON.stringify({ status: "ok" }));
  }
  if (request.method === "POST" && url.pathname === "/payments") {
    const payload = JSON.parse(await readBody(request));
    const reference = `GP-E2E-${String(++sequence).padStart(4, "0")}`;
    checkouts.set(reference, payload);
    return send(response, 201, JSON.stringify({
      data: {
        reference,
        checkout_url: `http://127.0.0.1:${port}/checkout/${reference}`,
        status: "pending",
      },
    }));
  }
  const match = url.pathname.match(/^\/checkout\/([^/]+)$/);
  if (request.method === "GET" && match) {
    const checkout = checkouts.get(match[1]);
    if (!checkout) return send(response, 404, "Paiement introuvable", "text/plain; charset=utf-8");
    return send(response, 200, `<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><title>GeniusPay Sandbox</title><style>body{font-family:Arial,sans-serif;background:#f4f6f2;color:#12382d;display:grid;min-height:100vh;place-items:center;margin:0}.card{background:white;padding:32px;border-radius:24px;box-shadow:0 18px 50px #1232;max-width:420px}button{width:100%;padding:16px;border:0;border-radius:12px;background:#d9f45a;font-weight:800;font-size:17px}</style><main class="card"><small>GENIUSPAY · SANDBOX LOCAL</small><h1>Activation BARAFOR</h1><p>Montant : <b>${checkout.amount} ${checkout.currency}</b></p><p>Aucun argent réel ne sera débité.</p><form method="post" action="/checkout/${match[1]}/complete"><button type="submit">Simuler le paiement réussi</button></form></main></html>`, "text/html; charset=utf-8");
  }
  const completion = url.pathname.match(/^\/checkout\/([^/]+)\/complete$/);
  if (request.method === "POST" && completion) {
    const reference = completion[1];
    const checkout = checkouts.get(reference);
    if (!checkout) return send(response, 404, "Paiement introuvable", "text/plain; charset=utf-8");
    const webhookBody = JSON.stringify({
      id: `delivery-${reference}`,
      event: "payment.success",
      data: { reference, status: "paid", metadata: checkout.metadata },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", webhookSecret).update(`${timestamp}.${webhookBody}`).digest("hex");
    const webhook = await fetch("http://127.0.0.1:3100/api/webhooks/geniuspay", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-signature": signature,
        "x-webhook-timestamp": timestamp,
        "x-webhook-environment": "sandbox",
        "x-webhook-delivery": `delivery-${reference}`,
      },
      body: webhookBody,
    });
    if (!webhook.ok) return send(response, 502, `Webhook refusé (${webhook.status})`, "text/plain; charset=utf-8");
    response.writeHead(303, { location: checkout.success_url });
    return response.end();
  }
  return send(response, 404, "Introuvable", "text/plain; charset=utf-8");
});

server.listen(port, "127.0.0.1", () => console.log(`Fake GeniusPay prêt sur http://127.0.0.1:${port}`));
