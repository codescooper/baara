"use client";

import { useState } from "react";

type ShopChoice = { id: string; name: string; role: string };

export default function AuthorizeAssistant({ query, assistantName, returnHost, accountEmail, shops }: { query: string; assistantName: string; returnHost: string; accountEmail: string; shops: ShopChoice[] }) {
  const [shopId, setShopId] = useState(shops[0]?.id || "");
  const [access, setAccess] = useState<"read" | "write">("read");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const answer = async (decision: "allow" | "deny") => {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, shopId, access, decision }),
      });
      const data = await response.json().catch(() => ({})) as { redirect?: string; error?: string };
      if (!response.ok || !data.redirect) throw new Error(data.error || "La connexion n’a pas pu être enregistrée. Réessayez.");
      window.location.assign(data.redirect);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "La connexion n’a pas pu être enregistrée. Réessayez.");
      setPending(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card assistant-consent" aria-labelledby="assistant-title">
        <div className="auth-brand"><span className="brand-mark">B</span><div><strong>BARAFOR</strong><small>Assistant</small></div></div>
        <p className="eyebrow">RELIER UN ASSISTANT</p>
        <h1 id="assistant-title">Autoriser {assistantName} ?</h1>
        <p><b>{assistantName}</b> demande à accéder à une boutique BARAFOR avec votre compte <b>{accountEmail}</b>. Il agira avec vos droits dans cette boutique, jamais plus.</p>
        <p className="auth-notice">Cette demande vient de <b>{returnHost}</b>. N’autorisez que si vous venez vous-même de lancer cette connexion depuis votre assistant.</p>

        {shops.length ? (
          <div className="auth-form">
            <label>
              Boutique
              <select value={shopId} onChange={(event) => setShopId(event.target.value)} disabled={pending}>
                {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name} · {shop.role}</option>)}
              </select>
            </label>
            <fieldset className="assistant-access" disabled={pending}>
              <legend>Ce que l’assistant peut faire</legend>
              <label className={access === "read" ? "active" : ""}>
                <input type="radio" name="access" checked={access === "read"} onChange={() => setAccess("read")} />
                <span><b>Lecture seule</b><small>Consulter les ventes, le stock, les dépenses et les crédits.</small></span>
              </label>
              <label className={access === "write" ? "active" : ""}>
                <input type="radio" name="access" checked={access === "write"} onChange={() => setAccess("write")} />
                <span><b>Lecture et écriture</b><small>En plus : enregistrer des ventes, des dépenses, des versements, ajuster le stock et modifier les produits. Chaque action est inscrite au journal.</small></span>
              </label>
            </fieldset>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="confirm" type="button" disabled={pending || !shopId} onClick={() => answer("allow")}>{pending ? "Patientez…" : "Autoriser"}</button>
            <button className="assistant-deny" type="button" disabled={pending} onClick={() => answer("deny")}>Refuser</button>
          </div>
        ) : <p className="auth-error" role="alert">Ce compte n’a accès à aucune boutique.</p>}
        <small>Vous pouvez couper cet accès à tout moment depuis la page « Assistants connectés » de BARAFOR.</small>
      </section>
    </main>
  );
}
