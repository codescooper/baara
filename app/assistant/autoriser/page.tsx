import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireChatGPTUser } from "../../chatgpt-auth";
import { parseAuthorizationRequest } from "../../lib/assistant/oauth";
import { connectableShops } from "../../lib/assistant/shops";
import { roleLabels } from "../../lib/permissions";
import AuthorizeAssistant from "./AuthorizeAssistant";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relier un assistant — BARAFOR", robots: { index: false } };

// Consent screen of the assistant connection (OAuth authorization endpoint). The person
// must be signed in to BARAFOR; they choose the shop and what the assistant may do.
export default async function AutoriserAssistant({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) if (typeof value === "string") params.set(key, value);
  const query = params.toString();
  const user = await requireChatGPTUser(`/assistant/autoriser?${query}`);
  // Same rule as everywhere else: the public address comes from operator configuration.
  // Without it (local development) the address typed in the browser is used.
  let publicOrigin = `http://${(await headers()).get("host") || "localhost:3000"}`;
  try { if (process.env.BAARA_PUBLIC_ORIGIN?.trim()) publicOrigin = new URL(process.env.BAARA_PUBLIC_ORIGIN.trim()).origin; } catch { /* keep */ }
  const request = await parseAuthorizationRequest(params, publicOrigin);

  if ("refusal" in request) {
    return (
      <main className="auth-shell">
        <section className="auth-card" aria-labelledby="assistant-title">
          <div className="auth-brand"><span className="brand-mark">B</span><div><strong>BARAFOR</strong><small>Assistant</small></div></div>
          <h1 id="assistant-title">Connexion impossible</h1>
          <p className="auth-error" role="alert">{request.refusal}</p>
          <p>Aucun accès n’a été donné. Vous pouvez fermer cette page.</p>
        </section>
      </main>
    );
  }
  const shops = (await connectableShops(user)).map((shop) => ({ id: shop.id, name: shop.name, role: roleLabels[shop.role] }));
  return <AuthorizeAssistant query={query} assistantName={request.client.clientName} returnHost={new URL(request.redirectUri).host} accountEmail={user.email} shops={shops} />;
}
