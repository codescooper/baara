"use client";

import { useState } from "react";
import { NavButton } from "./Sidebar";
import type { ShopPermissions, View } from "../types";

type Props = {
  view: View;
  setView: (v: View) => void;
  permissions: ShopPermissions;
  workshop?: boolean;
};

export function MobileNav({ view, setView, permissions, workshop = false }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const openView = (next: View) => {
    setView(next);
    setMenuOpen(false);
  };
  return (
    <>
    <nav className="mobile-nav" aria-label="Navigation mobile">
      <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => openView("accueil")} />
      {permissions.viewStock && <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => openView("stock")} />}
      {permissions.sell && <button
        className="scan-fab"
        aria-label="Ouvrir la caisse"
        onClick={() => {
          openView("caisse");
        }}
      >
        ＋
        <span>Vendre</span>
      </button>}
      {workshop ? <NavButton active={view === "atelier"} icon="⚒" label="Atelier" onClick={() => openView("atelier")} /> : permissions.manageExpenses && <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => openView("depenses")} />}
      <button className={menuOpen ? "active" : ""} type="button" aria-expanded={menuOpen} aria-controls="mobile-full-menu" onClick={() => setMenuOpen(true)}><span>☰</span>Menu</button>
    </nav>
    {menuOpen && <div className="mobile-menu-backdrop" onClick={() => setMenuOpen(false)}>
      <section id="mobile-full-menu" className="mobile-menu-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" onClick={(event) => event.stopPropagation()}>
        <div className="mobile-menu-title"><div><p className="eyebrow">TOUTES LES FONCTIONS</p><h2 id="mobile-menu-title">Menu de la boutique</h2></div><button type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}>×</button></div>
        <div className="mobile-menu-grid">
          <MenuItem icon="⌂" label="Accueil" onClick={() => openView("accueil")} />
          {permissions.sell && <MenuItem icon="▣" label="Caisse" onClick={() => openView("caisse")} />}
          {workshop && <MenuItem icon="⚒" label="Atelier de réparation" onClick={() => openView("atelier")} />}
          {permissions.viewStock && <MenuItem icon="▤" label="Stock" onClick={() => openView("stock")} />}
          {permissions.manageQr && <MenuItem icon="▦" label="QR produits" onClick={() => openView("qr")} />}
          {permissions.manageExpenses && <MenuItem icon="↗" label="Dépenses" onClick={() => openView("depenses")} />}
          {permissions.manageCredits && <MenuItem icon="↺" label="Crédits clients" onClick={() => openView("credit")} />}
          {permissions.viewDailyBalance && <MenuItem icon="≡" label="Journal" onClick={() => openView("journal")} />}
          {permissions.closeDay && <MenuItem icon="◇" label="Clôture du jour" onClick={() => openView("outils")} />}
          {permissions.manageShare && <MenuItem icon="◉" label="Tableau partagé" onClick={() => openView("partage")} />}
          {permissions.manageTeam && <MenuItem icon="♙" label="Mon équipe" onClick={() => openView("equipe")} />}
          <MenuItem icon="?" label="Aide et retours" onClick={() => openView("aide")} />
        </div>
      </section>
    </div>}
    </>
  );
}

function MenuItem({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick}><span aria-hidden="true">{icon}</span><b>{label}</b><em aria-hidden="true">→</em></button>;
}
