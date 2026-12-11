"use client";

import { useState } from "react";
import type { Shop } from "../types";
import { electronicsActivity, existingActivities, isElectronicsWorkshop } from "../lib/establishment-models";

// The establishment model chosen at onboarding can be changed later by the owner: a shop
// created as « Commerce » that also repairs phones turns on the workshop (réparation / SAV)
// for itself and for its technicians and receptionists.
export function ShopActivity({ shop, onChange }: { shop: Shop; onChange: (shop: Shop) => void }) {
  const [activity, setActivity] = useState(shop.activity);
  const [saved, setSaved] = useState(false);
  const known: readonly string[] = existingActivities;
  const options = known.includes(shop.activity) || shop.activity === electronicsActivity ? known : [shop.activity, ...known];
  return (
    <form className="shop-activity" onSubmit={(event) => { event.preventDefault(); onChange({ ...shop, activity }); setSaved(true); }}>
      <h3>Modèle d’établissement de « {shop.name} »</h3>
      <label><span>Activité</span>
        <select aria-label="Modèle d’établissement" value={activity} onChange={(event) => { setActivity(event.target.value); setSaved(false); }}>
          <optgroup label="Modèles spécialisés"><option value={electronicsActivity}>Atelier de réparation et vente électronique</option></optgroup>
          <optgroup label="Gestion standard">{options.map((value) => <option key={value} value={value}>{value}</option>)}</optgroup>
        </select>
      </label>
      <small>{isElectronicsWorkshop(activity)
        ? "Le module Réparation / SAV est disponible pour vous, les techniciens et l’accueil (bouton « Ouvrir l’atelier » sur l’Accueil)."
        : "Choisissez « Atelier de réparation et vente électronique » pour activer le module Réparation / SAV."}</small>
      <button type="submit" disabled={activity === shop.activity}>Enregistrer</button>
      {saved && <small role="status">Modèle enregistré. Il s’applique à toute l’équipe après synchronisation.</small>}
    </form>
  );
}
