"use client";

import { useState } from "react";
import { electronicsActivity, existingActivities, isElectronicsWorkshop } from "../lib/establishment-models";

type Props = {
  onComplete: (shop: {
    name: string;
    country: string;
    currency: string;
    language: string;
    activity: string;
  }) => void;
  identity: string;
};

export function Onboarding({ onComplete, identity }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("Côte d’Ivoire");
  const [currency, setCurrency] = useState("FCFA");
  const [language, setLanguage] = useState("Français");
  const [activity, setActivity] = useState("Commerce");

  const speakHelp = () => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(step === 1
      ? "Première étape. Écrivez le nom de votre boutique, puis choisissez votre activité."
      : "Deuxième étape. Vérifiez le pays, la monnaie et la langue, puis créez votre boutique."));
  };

  return (
    <main className="onboarding-shell">
      <form
        className="onboarding-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1) { setStep(2); return; }
          onComplete({ name, country, currency, language, activity });
        }}
      >
        <div className="brand">
          <span className="brand-mark">B</span>
          <div>
            <strong>BARAFOR</strong>
            <small>Votre activité, bien gérée.</small>
          </div>
        </div>
        <div className="onboarding-progress" aria-label={`Étape ${step} sur 2`}><span style={{ width: `${step * 50}%` }} /></div>
        <p className="eyebrow">ÉTAPE {step} SUR 2 · BIENVENUE {identity?.toUpperCase()}</p>
        <h1>{step === 1 ? "Commençons par votre boutique" : "Vérifiez ces informations"}</h1>
        <p>
          {step === 1 ? "Donnez seulement son nom et son activité. Vous pourrez modifier ces informations plus tard." : "Ces choix nous aident à afficher les bons montants et les bons mots."}
        </p>
        <button className="voice-help" type="button" onClick={speakHelp}>🔊 Écouter les instructions</button>

        {step === 1 ? <><label>
          Nom de la boutique
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex. Boutique Aminata"
          />
        </label>

        <label>
          Modèle d’établissement
          <select value={activity} onChange={(e) => setActivity(e.target.value)} aria-describedby="establishment-model-details">
            <optgroup label="Modèles spécialisés">
              <option value={electronicsActivity}>Atelier de réparation et vente électronique</option>
            </optgroup>
            <optgroup label="Gestion standard">
              {existingActivities.map(value => <option key={value} value={value}>{value}</option>)}
            </optgroup>
          </select>
          <small id="establishment-model-details">
            {isElectronicsWorkshop(activity)
              ? "Caisse et stock, avec dossiers de réparation, bons de dépôt et suivi client par code."
              : "Caisse, stock et gestion habituelle. Aucun module d’atelier n’est activé."}
          </small>
        </label></> : <>

        <p>Modèle choisi : <strong>{isElectronicsWorkshop(activity) ? "Atelier de réparation et vente électronique" : activity}</strong></p>
        <div className="form-row">
          <label>
            Pays
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            >
              <option>Côte d&rsquo;Ivoire</option>
              <option>Mali</option>
              <option>Sénégal</option>
              <option>Burkina Faso</option>
              <option>Guinée</option>
              <option>Bénin</option>
              <option>Togo</option>
              <option>Niger</option>
              <option>Cameroun</option>
            </select>
          </label>
          <label>
            Devise
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              <option>FCFA</option>
              <option>GNF</option>
              <option>GHS</option>
              <option>NGN</option>
              <option>XAF</option>
            </select>
          </label>
        </div>

        <div className="form-row">
          <label>
            Langue des boutons
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option>Français</option>
              <option>Bambara</option>
              <option>Dioula</option>
              <option>Wolof</option>
              <option>Anglais</option>
              <option>Swahili</option>
            </select>
          </label>
        </div>
        </>}

        <div className="onboarding-actions">
          {step === 2 && <button className="outline-button" type="button" onClick={() => setStep(1)}>← Retour</button>}
          <button className="confirm" type="submit">{step === 1 ? "Continuer →" : "Créer ma boutique →"}</button>
        </div>
        <small className="privacy-note">
          Vos données sont séparées de celles des autres boutiques et liées à
          votre compte Barafor.
        </small>
      </form>
    </main>
  );
}
