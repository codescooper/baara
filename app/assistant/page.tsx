import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { requireChatGPTUser } from "../chatgpt-auth";
import ConnectedAssistants from "./ConnectedAssistants";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Assistants connectés — BARAFOR", robots: { index: false } };

// Where a shop keeper finds the address to give to an assistant, and cuts a connection.
export default async function AssistantPage() {
  await requireChatGPTUser("/assistant");
  let origin = `http://${(await headers()).get("host") || "localhost:3000"}`;
  try { if (process.env.BAARA_PUBLIC_ORIGIN?.trim()) origin = new URL(process.env.BAARA_PUBLIC_ORIGIN.trim()).origin; } catch { /* keep */ }
  return (
    <main className="auth-shell">
      <section className="auth-card assistant-page" aria-labelledby="assistant-title">
        <Link className="auth-back" href="/boutique">← Retour à la boutique</Link>
        <div className="auth-brand"><span className="brand-mark">B</span><div><strong>BARAFOR</strong><small>Assistant</small></div></div>
        <h1 id="assistant-title">Assistants connectés</h1>
        <p>Reliez un assistant IA (Claude, ChatGPT…) à votre boutique pour lui demander vos ventes du jour, votre stock ou lui dicter une vente.</p>
        <ConnectedAssistants address={`${origin}/api/mcp`} />
      </section>
    </main>
  );
}
