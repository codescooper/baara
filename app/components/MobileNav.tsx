"use client";

import { NavButton } from "./Sidebar";
import type { View } from "../types";

type Props = {
  view: View;
  setView: (v: View) => void;
};

export function MobileNav({ view, setView }: Props) {
  return (
    <nav className="mobile-nav" aria-label="Navigation mobile">
      <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
      <NavButton active={view === "caisse"} icon="▣" label="Caisse" onClick={() => setView("caisse")} />
      <button
        className="scan-fab"
        aria-label="Ouvrir la caisse"
        onClick={() => {
          setView("caisse");
        }}
      >
        ＋
        <span>Vendre</span>
      </button>
      <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />
      <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />
    </nav>
  );
}
