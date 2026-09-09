"use client";

import { useState } from "react";
import { readApiJson } from "../lib/http";

export default function ActivateButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const activate = async () => {
    setPending(true); setError("");
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST" });
      const result = await readApiJson<{ checkoutUrl?: string }>(response, "Paiement indisponible. Réessayez dans un instant.");
      if (!result.checkoutUrl) throw new Error("Le lien de paiement est indisponible.");
      window.location.assign(result.checkoutUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Paiement indisponible");
      setPending(false);
    }
  };

  return <><button className="landing-primary billing-button" type="button" onClick={activate} disabled={pending}>{pending ? "Ouverture de GeniusPay…" : "Activer avec GeniusPay"}</button>{error && <p className="billing-error" role="alert">{error}</p>}</>;
}
