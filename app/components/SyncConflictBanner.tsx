"use client";

import type { SyncState } from "../types";
import { useState } from 'react';
import type { PendingConflict } from '../lib/sync';

// Silent conflict no longer possible: the shopkeeper sees what happened and decides
// which version to keep (AUDIT D1 / U5a).
export default function SyncConflictBanner({
  syncState,
  savedAt,
  onResolve,
  conflict,
  error = '',
}: {
  syncState: SyncState;
  savedAt: string;
  onResolve: (choice: "local" | "cloud") => Promise<void>;
  conflict: PendingConflict;
  error?: string;
}) {
  const [busy, setBusy] = useState(false);
  if (syncState !== "conflict") return null;
  const moment = new Date(savedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div role="alertdialog" aria-labelledby="sync-conflict-title" aria-live="assertive" className="sync-conflict-banner">
      <p>
        <b id="sync-conflict-title">Deux appareils ont modifié cette boutique.</b> Vos ventes de cet appareil (copie de {moment}) n’ont pas été envoyées :
        aucune donnée n’a été écrasée.
      </p>
      <div className="sync-conflict-actions">
        <button disabled={busy} type="button" className="landing-primary" onClick={async () => { if (!window.confirm('Remplacer la version en ligne par celle de cet appareil ? Les deux copies seront conservées localement.')) return; setBusy(true); try { await onResolve("local"); } finally { setBusy(false); } }}>
          Garder les données de cet appareil
        </button>
        <button disabled={busy} type="button" className="landing-secondary" onClick={async () => { setBusy(true); try { await onResolve("cloud"); } finally { setBusy(false); } }}>
          Charger la version du cloud
        </button>
      </div>
      <p>Les écritures automatiques sont suspendues pendant votre choix. Les versions ne sont pas fusionnées automatiquement.</p>
      <button type="button" className="outline-button" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(conflict, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'barafort-deux-versions.json'; link.click(); URL.revokeObjectURL(url);
      }}>Télécharger les deux versions</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

