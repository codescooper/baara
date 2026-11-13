"use client";

import { useState } from "react";

const LANGUAGES = [
  "Français",
  "English",
  "Bambara",
  "Wolof",
  "Swahili",
  "Arabe",
  "Portugais",
];

const SAMPLES: Record<string, string> = {
  Français: "Bienvenue dans ma boutique",
  English: "Welcome to my shop",
  Bambara: "Nimanwa jigi",
  Wolof: "Dalal jàmm ci gouy bi",
  Swahili: "Karibu dukani mwangu",
  Portugais: "Bem-vindo à minha loja",
};

export function Languages() {
  const [source, setSource] = useState("Français");
  const [target, setTarget] = useState("Bambara");
  const [text, setText] = useState("Bienvenue dans ma boutique");
  const [translated, setTranslated] = useState(
    "Prototype — modèle bambara à connecter et valider avec ses locuteurs."
  );

  const translate = () => {
    setTranslated(
      SAMPLES[target] ||
        `Prototype — modèle ${target.toLowerCase()} à connecter et valider avec ses locuteurs.`
    );
  };

  return (
    <div className="translation-page">
      <section className="translation-hero">
        <p className="eyebrow">PROTOTYPE · BARAFOR LANGUES</p>
        <h2>
          Nos langues parlent entre elles — et avec le monde.
        </h2>
        <p>
          Traduisez du texte ou de la voix entre langues africaines, français,
          anglais, arabe et portugais. Ce prototype utilise des phrases de
          démonstration; les modèles ouverts arriveront progressivement.
        </p>
      </section>

      <section className="translator">
        <div className="translator-pane">
          <label>
            Langue de départ
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              {LANGUAGES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Texte à traduire"
          />
          <button className="voice-action">◖)) Dicter</button>
        </div>

        <button
          className="swap"
          aria-label="Inverser les langues"
          onClick={() => {
            setSource(target);
            setTarget(source);
            setText(translated);
            setTranslated("");
          }}
        >
          ⇄
        </button>

        <div className="translator-pane result">
          <label>
            Langue d&rsquo;arrivée
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              {LANGUAGES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="translation-output">
            {translated || "La traduction apparaîtra ici."}
          </div>
          <button
            className="voice-action"
            onClick={() =>
              window.speechSynthesis?.speak(
                new SpeechSynthesisUtterance(translated)
              )
            }
          >
            ◖)) Écouter
          </button>
        </div>
      </section>

      <button className="translate-button" onClick={translate}>
        Traduire maintenant
      </button>

      <section className="language-note">
        <b>Approche communautaire et ouverte</b>
        <p>
          Chaque paire de langues sera évaluée avec ses locuteurs. BARAFOR
          financera les corpus et outils open source nécessaires, sans déclarer
          une langue prête avant validation.
        </p>
      </section>
    </div>
  );
}
