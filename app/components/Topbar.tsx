"use client";

import type { SyncState } from "../types";
import { formatFullDate } from "../lib/utils";

type Props = {
  title: string;
  identity: string;
  syncState: SyncState;
  online: boolean;
  lowStockCount: number;
  authProvider: "chatgpt" | "local";
};

export function Topbar({ title, identity, syncState, online, lowStockCount, authProvider }: Props) {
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
        <p className="eyebrow">{formatFullDate()}</p>
        <h1>{title}</h1>
      </div>
      <div className="top-actions">
        <a className="billing-link" href="/abonnement">Abonnement</a>
        <div className="identity-chip">
          <b>{identity || "Baara ID"}</b>
          <small>{syncLabel}</small>
        </div>
        <span className={`network ${online ? "is-online" : ""}`}>
          ● {online ? "En ligne" : "Hors connexion"}
        </span>
        {authProvider === "local" ? (
          <form action="/api/auth/logout" method="post" className="topbar-logout-form">
            <button className="logout-button" type="submit" aria-label="Se déconnecter de la boutique">
              <span aria-hidden="true">↪</span><b>Déconnexion</b>
            </button>
          </form>
        ) : (
          <a
            className="logout-button"
            href="/signout-with-chatgpt?return_to=%2F"
            target="_top"
            aria-label="Se déconnecter de la boutique"
          >
            <span aria-hidden="true">↪</span><b>Déconnexion</b>
          </a>
        )}
        <button className="icon-button" aria-label="Notifications">
          ♢
          <i>{lowStockCount}</i>
        </button>
      </div>
    </header>
  );
}
