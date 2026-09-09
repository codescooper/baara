"use client";

import { useState } from "react";

export function HelpCenter() {
  const [category, setCategory] = useState("Question");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category, message }),
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        setState("sent");
        setMessage("");
      })
      .catch(() => setState("error"));
  };

  return (
    <div className="help-grid">
      <section className="panel faq-panel">
        <p className="eyebrow">GUIDE RAPIDE</p>
        <h2>Bien démarrer avec Baara</h2>

        <details open>
          <summary>Comment enregistrer ma première vente ?</summary>
          <p>
            Ajoutez d&rsquo;abord vos produits dans Stock. Ouvrez ensuite
            Caisse, touchez les articles, choisissez le paiement et confirmez.
          </p>
        </details>

        <details>
          <summary>Que se passe-t-il sans connexion ?</summary>
          <p>
            Votre travail reste disponible sur cet appareil. L&rsquo;indicateur
            en haut confirme quand les données sont de nouveau synchronisées.
          </p>
        </details>

        <details>
          <summary>Comment corriger une vente ?</summary>
          <p>
            Ouvrez Outils, puis Dernières ventes. L&rsquo;annulation rétablit le
            stock et crée une preuve dans le journal.
          </p>
        </details>

        <details>
          <summary>Comment protéger mes données ?</summary>
          <p>
            Téléchargez régulièrement une sauvegarde depuis Outils. Chaque
            compte dispose d&rsquo;un espace séparé et protégé.
          </p>
        </details>

        <details>
          <summary>Comment modifier ou supprimer un produit ?</summary>
          <p>
            Allez dans Stock, appuyez sur le bouton ✎ pour modifier ou × pour
            supprimer un produit.
          </p>
        </details>
      </section>

      <form className="panel support-card" onSubmit={send}>
        <p className="eyebrow">SUPPORT PILOTE</p>
        <h2>Parlez-nous d&rsquo;un problème</h2>
        <p>
          Votre message sera lié à votre compte afin que l&rsquo;équipe puisse
          comprendre et suivre la demande.
        </p>

        <label>
          Type
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option>Question</option>
            <option>Problème bloquant</option>
            <option>Données ou synchronisation</option>
            <option>Suggestion</option>
          </select>
        </label>

        <label>
          Votre message
          <textarea
            required
            minLength={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Décrivez ce que vous avez observé, essayé ou souhaité."
          />
        </label>

        <button className="confirm" type="submit" disabled={state === "sending"}>
          {state === "sending"
            ? "Envoi…"
            : state === "sent"
              ? "Message envoyé ✓"
              : "Envoyer au support"}
        </button>

        {state === "sent" && (
          <p className="support-success">
            Merci ! Votre retour a été enregistré.
          </p>
        )}
        {state === "error" && (
          <p className="restore-error">
            L&rsquo;envoi a échoué. Réessayez plus tard.
          </p>
        )}
      </form>
    </div>
  );
}
