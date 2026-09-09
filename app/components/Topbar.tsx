"use client";

import type { SyncState } from "../types";
import { formatFullDate } from "../lib/utils";

type Props = {
  title: string;
  identity: string;
  syncState: SyncState;
  online: boolean;
  lowStockCount: number;
};

export function Topbar({ title, identity, syncState, online, lowStockCount }: Props) {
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
        <div className="identity-chip">
          <b>{identity || "Baara ID"}</b>
          <small>{syncLabel}</small>
        </div>
        <span className={`network ${online ? "is-online" : ""}`}>
          ● {online ? "En ligne" : "Hors connexion"}
        </span>
        <button className="icon-button" aria-label="Notifications">
          ♢
          <i>{lowStockCount}</i>
        </button>
      </div>
    </header>
  );
}
