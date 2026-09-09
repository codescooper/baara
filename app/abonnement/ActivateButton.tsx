"use client";

import { useState } from "react";

export default function ActivateButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const activate = async () => {
    setPending(true); setError("");
    try {
      const response = await fetch("/api/billing/checkout", { method: "POST" });
      const result = await response.json() as { checkoutUrl?: string; error?: string };
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Paiement indisponible");
      window.location.assign(result.checkoutUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Paiement indisponible");
      setPending(false);
    }
  };

  return <><button className="landing-primary billing-button" type="button" onClick={activate} disabled={pending}>{pending ? "Ouverture de GeniusPay…" : "Activer avec GeniusPay"}</button>{error && <p className="billing-error" role="alert">{error}</p>}</>;
}
