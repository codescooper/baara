"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Shown when getShopAccess refuses a suspended member (AUDIT S2 / U5c): the state is no
// longer silent, and the member can deliberately open their own independent shop
// instead of inheriting an owner role on the shop that suspended them.
export default function SuspendedAccessNotice({ message }: { message: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "error">("idle");

  const openOwnShop = async () => {
    setState("working");
    try {
      const response = await fetch("/api/shop/create", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error("refused");
      router.push("/boutique");
      router.refresh();
    } catch {
      setState("error");
    }
  };

  return (
    <main className="onboarding-shell">
      <div className="onboarding-card">
        <span className="brand-mark">B</span>
        <h1>Accès à cette boutique suspendu</h1>
        <p>{message}</p>
        <p>Vos données et celles de la boutique restent intactes. Personne d’autre n’a repris votre place.</p>
        <button className="landing-primary" type="button" onClick={openOwnShop} disabled={state === "working"}>
          {state === "working" ? "Ouverture…" : "Ouvrir ma propre boutique"}
        </button>
        {state === "error" && <p className="billing-help">L’ouverture a échoué. Vérifiez votre connexion et réessayez.</p>}
      </div>
    </main>
  );
}

