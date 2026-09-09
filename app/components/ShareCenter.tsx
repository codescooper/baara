"use client";

import { useEffect, useState } from "react";
import { readApiJson } from "../lib/http";

export function ShareCenter() {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const load = () => fetch("/api/share").then((response) => readApiJson<{ url?: string | null }>(response, "Impossible de charger le lien.")).then((data) => setUrl(data.url || null)).catch((error) => setNotice(error instanceof Error ? error.message : "Impossible de charger le lien.")).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async (regenerate = false) => {
    setLoading(true); setNotice("");
    try {
      const response = await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ regenerate }) });
      const data = await readApiJson<{ url?: string }>(response, "Impossible de créer le lien. Réessayez.");
      if (!data.url) throw new Error("Le lien n’a pas été créé.");
      setUrl(data.url); setNotice(regenerate ? "Nouveau lien créé. L’ancien ne fonctionne plus." : "Tableau partagé activé.");
    } catch { setNotice("L’action a échoué. Réessayez."); } finally { setLoading(false); }
  };

  const disable = async () => {
    if (!window.confirm("Désactiver ce lien ? Les personnes qui l’ont reçu ne verront plus le tableau.")) return;
    try {
      const response = await fetch("/api/share", { method: "DELETE" });
      await readApiJson<{ ok?: boolean }>(response, "Impossible de désactiver le lien.");
      setUrl(null); setNotice("Lien désactivé.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Impossible de désactiver le lien."); }
  };

  const copy = async () => { if (url) { await navigator.clipboard.writeText(url); setNotice("Lien copié. Vous pouvez l’envoyer par WhatsApp."); } };

  return <div className="share-center">
    <section className="share-hero"><div><p className="eyebrow">LECTURE SEULE</p><h2>La santé de la boutique en un coup d&rsquo;œil</h2><p>Partagez les chiffres essentiels avec un associé, un gérant ou un conseiller. Cette personne ne peut rien modifier.</p></div><span aria-hidden="true">◉</span></section>
    <section className="panel share-link-card">
      <h2>{url ? "Votre tableau est partageable" : "Créer un lien privé"}</h2>
      <p>Le lien donne accès au chiffre d&rsquo;affaires, aux dépenses, au bénéfice estimé, au stock faible et aux crédits en cours. Envoyez-le seulement à une personne de confiance.</p>
      {url && <label>Lien du tableau<input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /></label>}
      <div className="header-buttons">
        {!url && <button className="confirm" type="button" disabled={loading} onClick={() => create(false)}>Créer mon lien</button>}
        {url && <><button className="confirm" type="button" onClick={copy}>Copier pour WhatsApp</button><button className="outline-button" type="button" onClick={() => create(true)}>Changer le lien</button><button className="delete-share" type="button" onClick={disable}>Désactiver</button></>}
      </div>
      {notice && <p className="support-success" role="status">{notice}</p>}
    </section>
    <section className="panel share-safety"><h3>Ce que la personne pourra faire</h3><ul><li>✓ Voir les indicateurs et les décisions conseillées</li><li>✓ Consulter la date de dernière mise à jour</li><li>× Modifier les produits, ventes ou crédits</li><li>× Voir votre mot de passe ou entrer dans votre boutique</li></ul></section>
  </div>;
}
