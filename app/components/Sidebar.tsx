"use client";

import type { View, Shop } from "../types";

type Props = {
  view: View;
  setView: (v: View) => void;
  shop: Shop;
  identityKey: string;
  authProvider: "chatgpt" | "local";
};

export function Sidebar({ view, setView, shop, identityKey, authProvider }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">B</span>
        <div>
          <strong>BAARA</strong>
          <small>Votre activité, bien gérée.</small>
        </div>
      </div>
      <nav aria-label="Navigation principale">
        <NavButton active={view === "accueil"} icon="⌂" label="Accueil" onClick={() => setView("accueil")} />
        <NavButton active={view === "caisse"} icon="▣" label="Caisse" onClick={() => setView("caisse")} />
        <NavButton active={view === "stock"} icon="▤" label="Stock" onClick={() => setView("stock")} />
        <NavButton active={view === "depenses"} icon="↗" label="Dépenses" onClick={() => setView("depenses")} />
        <NavButton active={view === "credit"} icon="↺" label="Crédit pilote" onClick={() => setView("credit")} />
        <NavButton active={view === "journal"} icon="≡" label="Journal" onClick={() => setView("journal")} />
        <NavButton active={view === "outils"} icon="◇" label="Outils" onClick={() => setView("outils")} />
        <NavButton active={view === "aide"} icon="?" label="Aide" onClick={() => setView("aide")} />
        {identityKey.toLowerCase() === "codescooper@gmail.com" && (
          <NavButton active={view === "pilotage"} icon="◎" label="Pilotage" onClick={() => setView("pilotage")} />
        )}
      </nav>
      <div className="shop-card">
        <span className="avatar">{shop.name.slice(0, 2).toUpperCase()}</span>
        <div>
          <b>{shop.name}</b>
          <small>{shop.activity} · {shop.currency}</small>
        </div>
        {authProvider === "local" ? (
          <form action="/api/auth/logout" method="post">
            <button className="session-action" type="submit">Déconnexion</button>
          </form>
        ) : (
          <a
            className="session-action"
            href="/signout-with-chatgpt?return_to=%2F"
            target="_top"
          >
            Déconnexion
          </a>
        )}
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
