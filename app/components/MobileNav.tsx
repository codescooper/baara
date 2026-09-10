"use client";

import { NavButton } from "./Sidebar";
import type { ShopPermissions, View } from "../types";

type Props = {
  view: View;
  setView: (v: View) => void;
  permissions: ShopPermissions;
};

export function MobileNav({ view, setView, permissions }: Props) {
  return (
    <nav className="mobile-nav" aria-label="Navigation mobile">
      <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
      {permissions.manageStock && <NavButton active={view === "qr"} icon="▦" label="QR" onClick={() => setView("qr")} />}
      {permissions.sell && <button
        className="scan-fab"
        aria-label="Ouvrir la caisse"
        onClick={() => {
          setView("caisse");
        }}
      >
        ＋
        <span>Vendre</span>
      </button>}
      {permissions.manageStock && <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />}
      {permissions.manageExpenses && <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />}
    </nav>
  );
}
