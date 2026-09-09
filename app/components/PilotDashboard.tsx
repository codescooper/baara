"use client";

import { useEffect, useState } from "react";
import type { PilotFeedback } from "../types";

export function PilotDashboard() {
  const [data, setData] = useState<{
    feedback: PilotFeedback[];
    shops: number;
    events: number;
    activeUsers: number;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    fetch("/api/feedback")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() =>
        setData({ feedback: [], shops: 0, events: 0, activeUsers: 0 })
      );
  }, [refresh]);

  const update = (id: number, status: PilotFeedback["status"]) =>
    fetch("/api/feedback", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status }),
    }).then(() => setRefresh((x) => x + 1));

  const openCount =
    data?.feedback.filter((x) => x.status !== "resolved").length ?? "—";

  return (
    <div className="pilot-dashboard">
      <section className="pilot-hero">
        <div>
          <p className="eyebrow">PILOTE FERMÉ · 7 DERNIERS JOURS</p>
          <h2>Le terrain, en un coup d&rsquo;œil.</h2>
          <p>
            Suivez l&rsquo;adoption et traitez les retours avant
            d&rsquo;élargir l&rsquo;accès.
          </p>
        </div>
        <span>Accès propriétaire</span>
      </section>

      <section className="pilot-metrics">
        <article>
          <small>Boutiques configurées</small>
          <strong>{data?.shops ?? "—"}</strong>
          <p>Cible pilote : 3 à 5</p>
        </article>
        <article>
          <small>Pilotes actifs</small>
          <strong>{data?.activeUsers ?? "—"}</strong>
          <p>Au moins une opération</p>
        </article>
        <article>
          <small>Opérations récentes</small>
          <strong>{data?.events ?? "—"}</strong>
          <p>Cible : 100 opérations</p>
        </article>
        <article>
          <small>Retours ouverts</small>
          <strong>{openCount}</strong>
          <p>À traiter avant extension</p>
        </article>
      </section>

      <section className="panel launch-checklist">
        <div className="section-title">
          <div>
            <p className="eyebrow">CHECKLIST DE LANCEMENT</p>
            <h2>Ouverture aux premiers pilotes</h2>
          </div>
        </div>
        <div>
          <span className="done">✓ Version privée et données séparées</span>
          <span className="done">✓ Journal, sauvegarde et support</span>
          <span>○ Ajouter 3 à 5 adresses e-mail</span>
          <span>○ Faire une session guidée par commerçant</span>
          <span>○ Revue après 100 opérations réelles</span>
        </div>
      </section>

      <section className="panel feedback-inbox">
        <div className="section-title">
          <div>
            <p className="eyebrow">BOÎTE DE RÉCEPTION</p>
            <h2>Retours des pilotes</h2>
          </div>
        </div>
        {data?.feedback.map((item) => (
          <article key={item.id}>
            <span className={`feedback-status ${item.status}`}>
              {item.status === "new"
                ? "Nouveau"
                : item.status === "reviewing"
                  ? "En cours"
                  : "Résolu"}
            </span>
            <div>
              <b>{item.category}</b>
              <p>{item.message}</p>
              <small>
                {item.owner_email} ·{" "}
                {new Intl.DateTimeFormat("fr-FR", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(`${item.created_at}Z`))}
              </small>
            </div>
            <select
              value={item.status}
              onChange={(e) =>
                update(item.id, e.target.value as PilotFeedback["status"])
              }
            >
              <option value="new">Nouveau</option>
              <option value="reviewing">En cours</option>
              <option value="resolved">Résolu</option>
            </select>
          </article>
        ))}
        {data?.feedback.length === 0 && (
          <div className="journal-empty">
            Aucun retour pour le moment. Les retours des pilotes apparaîtront
            ici.
          </div>
        )}
      </section>
    </div>
  );
}
