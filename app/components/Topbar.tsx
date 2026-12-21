"use client";

import { useEffect, useRef, useState } from "react";
import type { ShopRole, SyncState } from "../types";
import { formatFullDate } from "../lib/utils";
import { roleLabels } from "../lib/permissions";
import { clearLastSession } from "../lib/sync";
import { ShopSwitcher } from "./ShopSwitcher";

type Props = {
  title: string;
  showDate: boolean;
  identity: string;
  syncState: SyncState;
  online: boolean;
  authProvider: "chatgpt" | "local";
  isAdmin: boolean;
  onOpenPilotage: () => void;
  role: ShopRole;
  canManageSubscription: boolean;
  onOpenSettings: () => void;
};

// Only the title stays in view. The account, the subscription and signing out are one tap
// away, and the connection is only mentioned when something is wrong with it.
export function Topbar({ title, showDate, identity, syncState, online, authProvider, isAdmin, onOpenPilotage, role, canManageSubscription, onOpenSettings }: Props) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const name = identity || "Barafor ID";
  const syncLabel =
    syncState === "syncing"
      ? "Synchronisation…"
      : syncState === "synced"
        ? "Données sécurisées"
        : syncState === "error"
          ? "À resynchroniser"
          : "Mode appareil";

  return (
    <header className="topbar">
      <div>
        {showDate && <p className="eyebrow">{formatFullDate()}</p>}
        <h1>{title}</h1>
      </div>
      <div className="top-actions">
        <ShopSwitcher online={online} compact />
        {(!online || syncState === "error") && <span className="network-alert" role="status">{online ? "À resynchroniser" : "Hors connexion"}</span>}
        <div className="account" ref={menu}>
          <button type="button" className="account-button" aria-label="Mon compte" aria-expanded={open} aria-controls="account-menu" onClick={() => setOpen((value) => !value)}>{name.slice(0, 2).toUpperCase()}</button>
          {open && <div id="account-menu" className="account-menu">
            <p><b>{name}</b><small>{roleLabels[role]} · {online ? syncLabel : "Hors connexion"}</small></p>
            {canManageSubscription && <button type="button" onClick={() => { setOpen(false); onOpenSettings(); }}>Ma boutique</button>}
            {canManageSubscription && <a href="/abonnement">Abonnement</a>}
            {isAdmin && <button type="button" onClick={() => { setOpen(false); onOpenPilotage(); }} aria-label="Ouvrir le pilotage et inviter des testeurs">Pilotage</button>}
            {authProvider === "local" ? (
              <form action="/api/auth/logout" method="post" onSubmit={clearLastSession}>
                <button type="submit" aria-label="Se déconnecter de la boutique">Déconnexion</button>
              </form>
            ) : (
              <a href="/signout-with-chatgpt?return_to=%2F" onClick={clearLastSession} target="_top" aria-label="Se déconnecter de la boutique">Déconnexion</a>
            )}
          </div>}
        </div>
      </div>
    </header>
  );
}
