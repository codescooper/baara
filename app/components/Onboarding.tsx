"use client";

import { useState } from "react";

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
  const [name, setName] = useState("");
  const [country, setCountry] = useState("Côte d’Ivoire");
  const [currency, setCurrency] = useState("FCFA");
  const [language, setLanguage] = useState("Français");
  const [activity, setActivity] = useState("Commerce");

  return (
    <main className="onboarding-shell">
      <form
        className="onboarding-card"
        onSubmit={(e) => {
          e.preventDefault();
          onComplete({ name, country, currency, language, activity });
        }}
      >
        <div className="brand">
          <span className="brand-mark">B</span>
          <div>
            <strong>BAARA</strong>
            <small>Votre activité, bien gérée.</small>
          </div>
        </div>
        <p className="eyebrow">BIENVENUE {identity?.toUpperCase()}</p>
        <h1>Configurons votre boutique</h1>
        <p>
          Quelques informations suffisent. Votre espace sera vide et prêt pour
          vos vraies données.
        </p>

        <label>
          Nom de la boutique
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex. Boutique Aminata"
          />
        </label>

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
            Activité
            <select
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
            >
              <option>Commerce</option>
              <option>Restauration</option>
              <option>Services</option>
              <option>Artisanat</option>
              <option>Agriculture</option>
              <option>Éducation</option>
            </select>
          </label>
          <label>
            Langue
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

        <button className="confirm" type="submit">
          Créer mon espace sécurisé →
        </button>
        <small className="privacy-note">
          Vos données sont séparées de celles des autres boutiques et liées à
          votre compte Baara.
        </small>
      </form>
    </main>
  );
}
