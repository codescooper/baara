"use client";

import { useCallback, useEffect, useState } from "react";
import type { PilotFeedback } from "../types";
import type { View } from "../types";
import { readApiJson } from "../lib/http";
import { FEATURE_GUIDES } from "../lib/feature-guides";

export function HelpCenter({ initialCategory, guideViews = [], onOpenGuide }: { initialCategory?: string; guideViews?: View[]; onOpenGuide?: (view: View) => void }) {
  const [category, setCategory] = useState(initialCategory || "Question");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [feedback, setFeedback] = useState<PilotFeedback[]>([]);

  const [historyError,setHistoryError]=useState("");
  const [historyLoaded,setHistoryLoaded]=useState(false);
  const loadFeedback=useCallback(async (signal?:AbortSignal)=>{
    try{
      const response=await fetch("/api/feedback?scope=mine",{cache:"no-store",signal});
      const data=await readApiJson<{feedback:PilotFeedback[]}>(response,"Impossible de charger vos demandes.");
      if(!signal?.aborted){setFeedback(data.feedback);setHistoryError("");}
    }catch(e){
      if(!signal?.aborted)setHistoryError(e instanceof Error?e.message:"Impossible de charger vos demandes.");
    }finally{if(!signal?.aborted)setHistoryLoaded(true);}
  },[]);

  useEffect(()=>{const c=new AbortController();void Promise.resolve().then(()=>loadFeedback(c.signal));return ()=>c.abort();},[loadFeedback]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category, message }),
    })
      .then((r) => readApiJson<{ok?:true}>(r,"Votre demande n’a pas été enregistrée."))
      .then((result) => {
        if(!result.ok)throw new Error();
        setState("sent");
        setMessage("");
        loadFeedback();
      })
      .catch(() => setState("error"));
  };

  return (
    <div className="help-grid">
      <section className="panel faq-panel">
        <p className="eyebrow">GUIDE RAPIDE</p>
        <h2>Bien démarrer avec Barafor</h2>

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
            Votre travail reste disponible sur cet appareil. La mention
            « Hors connexion » disparaît en haut quand tout est de nouveau synchronisé.
          </p>
        </details>

        <details>
          <summary>Comment corriger une vente ?</summary>
          <p>
            Ouvrez Argent, puis Clôture et ventes. L&rsquo;annulation rétablit le
            stock et crée une preuve dans le journal.
          </p>
        </details>

        <details>
          <summary>Comment protéger mes données ?</summary>
          <p>
            Téléchargez régulièrement une sauvegarde depuis Argent, Clôture et ventes. Chaque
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

      {guideViews.length > 0 && <section className="panel guide-library">
        <p className="eyebrow">TUTORIELS PAS À PAS</p>
        <h2>Revoir une explication</h2>
        <p>Choisissez une fonction. Le guide se relance sans modifier les données de la boutique.</p>
        <div>{guideViews.map((guideView) => { const guide = FEATURE_GUIDES[guideView]; return guide ? <button key={guideView} type="button" onClick={() => onOpenGuide?.(guideView)}><span aria-hidden="true">{guide.icon}</span><b>{guide.label}</b><small>{guide.purpose}</small><em>Revoir →</em></button> : null; })}</div>
      </section>}

      <section className="panel assistant-help">
        <p className="eyebrow">ASSISTANT IA</p>
        <h2>Relier un assistant à la boutique</h2>
        <p>Demandez vos ventes du jour ou dictez une vente à Claude ou ChatGPT. Vous choisissez la boutique et ce que l&rsquo;assistant peut faire, et vous pouvez couper l&rsquo;accès à tout moment.</p>
        <a className="assistant-help-link" href="/assistant">Assistants connectés →</a>
      </section>

      <form className="panel support-card" onSubmit={send}>
        <p className="eyebrow">VOS RETOURS BÊTA</p>
        <h2>Dites-nous ce qu&rsquo;il faut adapter</h2>
        <p>
          Une difficulté, une idée ou une manière de travailler différente ?
          Envoyez-la ici. L&rsquo;équipe vous répondra dans cet espace.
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
            <option>Adapter à mon activité</option>
            <option>Demande BARRA+FORT</option>
            <option>Je n&rsquo;ai pas compris</option>
          </select>
        </label>

        <label>
          Votre message
          <textarea
            required
            minLength={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Exemple : je vends au carton et à la pièce, comment enregistrer les deux ?"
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

      <section className="panel feedback-history">
        <p className="eyebrow">SUIVI DE VOS DEMANDES</p>
        <h2>Vos messages et nos réponses</h2>
        <p>Retrouvez ici les réponses du support à vos demandes, sans e-mail ni SMS.</p>
        <button className="outline-button" type="button" onClick={()=>void loadFeedback()}>Actualiser mes demandes</button>
        {historyError&&<p className="restore-error" role="alert">{historyError}</p>}
        {!historyLoaded&&<p role="status">Chargement de vos demandes…</p>}
        {feedback.map((item) => (
          <article key={item.id}>
            <span className={`feedback-status ${item.status}`}>
              {item.status === "new" ? "Reçu" : item.status === "reviewing" ? "En cours" : "Traité"}
            </span>
            <div><b>{item.category}</b><p>{item.message}</p></div>
            {item.response && <blockquote><b>Réponse BARAFOR</b><p>{item.response}</p></blockquote>}
          </article>
        ))}
        {historyLoaded&&!historyError&&!feedback.length && <div className="journal-empty">Vos demandes apparaîtront ici après leur envoi.</div>}
      </section>
    </div>
  );
}
