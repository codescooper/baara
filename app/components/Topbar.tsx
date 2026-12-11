"use client";

import type { ShopRole, SyncState } from "../types";
import { formatFullDate } from "../lib/utils";
import { roleLabels } from "../lib/permissions";
import { clearLastSession } from "../lib/sync";
import { ShopSwitcher } from "./ShopSwitcher";

type Props = {
  title: string;
  identity: string;
  syncState: SyncState;
  online: boolean;
  lowStockCount: number;
  authProvider: "chatgpt" | "local";
  onOpenStock: () => void;
  isAdmin: boolean;
  onOpenPilotage: () => void;
  role: ShopRole;
  canManageSubscription: boolean;
  canManageTeam: boolean;
  onOpenTeam: () => void;
  canViewStock: boolean;
};

export function Topbar({ title, identity, syncState, online, lowStockCount, authProvider, onOpenStock, isAdmin, onOpenPilotage, role, canManageSubscription, canManageTeam, onOpenTeam, canViewStock }: Props) {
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
        <ShopSwitcher online={online} compact />
        {isAdmin && <button className="pilotage-shortcut" type="button" onClick={onOpenPilotage} aria-label="Ouvrir le pilotage et inviter des testeurs"><span>◎</span><b>Pilotage</b></button>}
        {canManageTeam && <button className="team-shortcut" type="button" onClick={onOpenTeam} aria-label="Ouvrir la gestion de mon équipe"><span>♙</span><b>Équipe</b></button>}
        {canManageSubscription && <a className="billing-link" href="/abonnement">Abonnement</a>}
        <div className="identity-chip">
          <b>{identity || "Barafor ID"}</b>
          <small>{syncLabel}</small>
          <em className="role-label">{roleLabels[role]}</em>
        </div>
        <span className={`network ${online ? "is-online" : ""}`}>
          ● {online ? "En ligne" : "Hors connexion"}
        </span>
        {authProvider === "local" ? (
          <form action="/api/auth/logout" method="post" className="topbar-logout-form" onSubmit={clearLastSession}>
            <button className="logout-button" type="submit" aria-label="Se déconnecter de la boutique">
              <span aria-hidden="true">↪</span><b>Déconnexion</b>
            </button>
          </form>
        ) : (
          <a
            className="logout-button"
            href="/signout-with-chatgpt?return_to=%2F"
            onClick={clearLastSession}
            target="_top"
            aria-label="Se déconnecter de la boutique"
          >
            <span aria-hidden="true">↪</span><b>Déconnexion</b>
          </a>
        )}
        {canViewStock && <button
          className="icon-button"
          type="button"
          onClick={onOpenStock}
          aria-label={lowStockCount > 0 ? `${lowStockCount} produit(s) bientôt épuisé(s). Voir le stock.` : "Voir le stock"}
          title={lowStockCount > 0 ? "Produits bientôt épuisés" : "Voir le stock"}
        >
          <span aria-hidden="true">▤</span>
          <i>{lowStockCount}</i>
        </button>}
      </div>
    </header>
  );
}
