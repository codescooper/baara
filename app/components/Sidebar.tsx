"use client";

import type { View, Shop, ShopPermissions } from "../types";

type Props = {
  view: View;
  setView: (v: View) => void;
  shop: Shop;
  isAdmin: boolean;
  permissions: ShopPermissions;
  workshop?: boolean;
};

export function Sidebar({ view, setView, shop, isAdmin, permissions, workshop = false }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">B</span>
        <div>
          <strong>BARAFOR</strong>
          <small>Votre activité, bien gérée.</small>
        </div>
      </div>
      <nav aria-label="Navigation principale">
        <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
        {permissions.sell && <NavButton active={view === "caisse"} icon="▣" label="Caisse" onClick={() => setView("caisse")} />}
        {workshop && <NavButton active={view === "atelier"} icon="⚒" label="Atelier" onClick={() => setView("atelier")} />}
        {permissions.viewStock && <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />}
        {permissions.manageTeam && <NavButton active={view === "equipe"} icon="♙" label="Mon équipe" onClick={() => setView("equipe")} />}
        {permissions.manageQr && <NavButton active={view === "qr"} icon="▦" label="QR produits" onClick={() => setView("qr")} />}
        {permissions.manageExpenses && <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />}
        {permissions.manageCredits && <NavButton active={view === "credit"} icon="↺" label="Crédits clients" onClick={() => setView("credit")} />}
        {permissions.viewDailyBalance && <NavButton active={view === "journal"} icon="≡" label="Journal" onClick={() => setView("journal")} />}
        {permissions.closeDay && <NavButton active={view === "outils"} icon="◇" label="Outils" onClick={() => setView("outils")} />}
        {permissions.manageShare && <NavButton active={view === "partage"} icon="◉" label="Tableau partagé" onClick={() => setView("partage")} />}
        <NavButton active={view === "aide"} icon="?" label="Aide" onClick={() => setView("aide")} />
        {isAdmin && (
          <NavButton active={view === "pilotage"} icon="◎" label="Pilotage" onClick={() => setView("pilotage")} />
        )}
      </nav>
      <div className="shop-card">
        <span className="avatar">{shop.name.slice(0, 2).toUpperCase()}</span>
        <div>
          <b>{shop.name}</b>
          <small>{shop.activity} · {shop.currency}</small>
        </div>
      </div>
    </aside>
  );
}

export function NavButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) {
  return (
    <button className={active ? "active" : ""} onClick={onClick}>
      <span>{icon}</span>
      {label}
    </button>
  );
}
