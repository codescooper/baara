"use client";

import { useCallback, useEffect, useState } from "react";

type Connection = { id: string; assistantName: string; shopName: string; scope: "read" | "write"; createdAt: string; lastUsedAt: string | null; mine: boolean; accountName: string };

const day = (iso: string | null) => iso ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "jamais";

export default function ConnectedAssistants({ address }: { address: string }) {
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/assistant-connections", { cache: "no-store" });
      const data = await response.json() as { connections?: Connection[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Lecture impossible");
      setConnections(data.connections || []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Lecture impossible"); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const disconnect = async (connection: Connection) => {
    if (!window.confirm(`Couper l’accès de ${connection.assistantName} à « ${connection.shopName} » ?`)) return;
    setError("");
    const response = await fetch(`/api/assistant-connections?id=${encodeURIComponent(connection.id)}`, { method: "DELETE" });
    if (!response.ok) setError("La connexion n’a pas pu être coupée. Réessayez.");
    await load();
  };

  return (
    <div className="assistant-panel">
      <h2>1. L’adresse à donner à votre assistant</h2>
      <p>Dans votre assistant, ajoutez un connecteur personnalisé (MCP) et collez cette adresse. Il vous demandera ensuite de vous connecter à BARAFOR et de choisir la boutique.</p>
      <div className="assistant-address">
        <code>{address || "…"}</code>
        <button type="button" disabled={!address} onClick={async () => { try { await navigator.clipboard.writeText(address); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copiée" : "Copier"}</button>
      </div>

      <h2>2. Les assistants reliés</h2>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {connections === null ? <p>Chargement…</p> : connections.length === 0 ? <p>Aucun assistant n’est relié pour l’instant.</p> : (
        <ul className="assistant-list">
          {connections.map((connection) => (
            <li key={connection.id}>
              <div>
                <b>{connection.assistantName}</b>
                <span>{connection.shopName} · {connection.scope === "write" ? "lecture et écriture" : "lecture seule"}{connection.mine ? "" : ` · relié par ${connection.accountName || "un membre de l’équipe"}`}</span>
                <small>Relié le {day(connection.createdAt)} · dernière utilisation : {day(connection.lastUsedAt)}</small>
              </div>
              <button type="button" onClick={() => disconnect(connection)}>Déconnecter</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
