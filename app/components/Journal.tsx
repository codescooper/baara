"use client";

import { useEffect, useState } from "react";
import type { JournalEvent } from "../types";
import { money, formatEventDate, EVENT_LABELS } from "../lib/utils";
import { readApiJson } from "../lib/http";

type Props = { currency: string };

export function Journal({ currency }: Props) {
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
          <p className="eyebrow">REGISTRE SÉCURISÉ</p>
          <h2>
            {events.length} preuve{events.length > 1 ? "s" : ""}
          </h2>
        </div>
        <span className="trust-note">✓ Historique non modifiable</span>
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
            <article key={event.id}>
              <span className={`journal-kind ${event.event_type}`}>
                {EVENT_LABELS[event.event_type] || event.event_type}
              </span>
              <div>
                <b>{event.label}</b>
                <small>{formatEventDate(event.created_at)}</small>
              </div>
              <strong>{money(event.amount, currency)}</strong>
              <code>{event.reference}</code>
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
