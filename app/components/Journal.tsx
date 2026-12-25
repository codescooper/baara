"use client";

import { useEffect, useState } from "react";
import type { JournalEvent } from "../types";
import { money, formatEventDate, EVENT_LABELS } from "../lib/utils";
import { readApiJson } from "../lib/http";

type Props = { currency: string; showSensitiveFinance: boolean };

const ROLE_LABELS: Record<string, string> = {
  owner: "Propriétaire", manager: "Gérant", cashier: "Caisse", stocker: "Stock", technician: "Technicien", accountant: "Comptabilité",
};

export function Journal({ currency, showSensitiveFinance }: Props) {
  const [events, setEvents] = useState<JournalEvent[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/events?q=${encodeURIComponent(query)}`)
        .then((r) => readApiJson<{ events?: JournalEvent[] }>(r, "Impossible de charger le journal."))
        .then((data) => setEvents(data.events || []))
        .catch(() => setEvents([]))
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <section className="panel journal-panel">
      <div className="section-title">
        <div>
          <p className="eyebrow">JOURNAL DE LA BOUTIQUE</p>
          <h2>
            {events.length} action{events.length > 1 ? "s" : ""}
          </h2>
        </div>
        <span className="trust-note">✓ Auteur et heure conservés</span>
      </div>

      <label className="journal-search">
        <span>⌕</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une opération ou une référence…"
        />
      </label>

      <div className="journal-list">
        {loading ? (
          <div className="journal-empty">Chargement…</div>
        ) : (
          events.map((event) => (
            <article key={event.id} className={event.metadata?.expenseOccurredOn ? "backdated-entry" : event.event_type === "sale" && showSensitiveFinance ? "journal-sale" : ""}>
              <span className={`journal-kind ${event.event_type}`}>
                {EVENT_LABELS[event.event_type] || event.event_type}
              </span>
              <div>
                <b>{event.label}</b>
                {event.metadata?.expenseOccurredOn&&event.metadata.expenseRecordedAt&&<small>Dépense du {event.metadata.expenseOccurredOn.split("-").reverse().join("/")} · Enregistrée le {formatEventDate(event.metadata.expenseRecordedAt)}</small>}
                <small>{event.metadata?.actorName || event.metadata?.actorEmail || "Compte boutique"}{event.metadata?.actorRole ? ` · ${ROLE_LABELS[event.metadata.actorRole] || event.metadata.actorRole}` : ""}{event.metadata?.assistant ? ` · via l’assistant ${event.metadata.assistant}` : ""}</small>
                <small>{formatEventDate(event.created_at)}{event.metadata?.method ? ` · ${event.metadata.method}` : ""}</small>
                {event.metadata?.saleUnconfirmed && <small className="journal-unconfirmed">Vente pas encore reçue par le serveur : à vérifier si cela dure</small>}
              </div>
              <strong>{event.amount ? money(event.amount, event.metadata?.expenseCurrency || currency) : "—"}</strong>
              <code>{event.reference}</code>
              {event.event_type === "sale" && showSensitiveFinance && (
                <div className="journal-finance" aria-label="Rentabilité de la vente">
                  <span><small>Coût d’achat</small><b>{event.metadata?.purchaseCost == null ? "En attente" : money(event.metadata.purchaseCost, currency)}</b></span>
                  <span><small>Prix de vente</small><b>{money(event.metadata?.saleAmount ?? event.amount, currency)}</b></span>
                  <span className="profit"><small>Bénéfice brut</small><b>{event.metadata?.grossProfit == null ? "En attente" : money(event.metadata.grossProfit, currency)}</b></span>
                  <em>Avant dépenses de fonctionnement</em>
                </div>
              )}
            </article>
          ))
        )}
        {!loading && !events.length && (
          <div className="journal-empty">
            {query
              ? "Aucune preuve trouvée."
              : "Votre prochaine opération apparaîtra ici."}
          </div>
        )}
      </div>
    </section>
  );
}
