"use client";

import { useState } from "react";
import type { View } from "../types";
import { FEATURE_GUIDES } from "../lib/feature-guides";

export function FeatureGuide({ view, onComplete, onClose }: { view: View; onComplete: (view: View) => void; onClose: () => void }) {
  const guide = FEATURE_GUIDES[view];
  const [step, setStep] = useState(0);
  if (!guide) return null;
  const current = guide.steps[step];
  const last = step === guide.steps.length - 1;
  const speak = () => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(`${current.title}. ${current.text}${current.tip ? `. ${current.tip}` : ""}`));
  };
  return <div className="feature-guide-backdrop">
    <section className="feature-guide" role="dialog" aria-modal="true" aria-labelledby="feature-guide-title">
      <button className="close" type="button" aria-label="Fermer et revoir plus tard" onClick={onClose}>×</button>
      <div className="feature-guide-heading"><span aria-hidden="true">{guide.icon}</span><div><p className="eyebrow">PREMIÈRE UTILISATION · {step + 1}/{guide.steps.length}</p><h2 id="feature-guide-title">{guide.label}</h2><p>{guide.purpose}</p></div></div>
      <div className="feature-guide-progress" aria-label={`Étape ${step + 1} sur ${guide.steps.length}`}><span style={{ width: `${((step + 1) / guide.steps.length) * 100}%` }} /></div>
      <article className="feature-guide-step"><small>ÉTAPE {step + 1}</small><h3>{current.title}</h3><p>{current.text}</p>{current.tip && <b>{current.tip}</b>}</article>
      <button className="voice-help" type="button" onClick={speak}>🔊 Écouter cette explication</button>
      <div className="feature-guide-actions">
        <button className="text-button" type="button" onClick={() => onComplete(view)}>Passer le tutoriel</button>
        {step > 0 && <button className="outline-button" type="button" onClick={() => setStep((currentStep) => currentStep - 1)}>← Retour</button>}
        <button className="confirm" type="button" onClick={() => last ? onComplete(view) : setStep((currentStep) => currentStep + 1)}>{last ? "J’ai compris · commencer" : "Continuer →"}</button>
      </div>
    </section>
  </div>;
}
