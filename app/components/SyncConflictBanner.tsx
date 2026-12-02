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
        <b id="sync-conflict-title">Deux appareils ont modifié la même information.</b> Les ventes, dépenses, crédits et mouvements de stock
        des deux appareils sont gardés (copie de cet appareil : {moment}). Il reste seulement à choisir la bonne valeur pour :
      </p>
      {conflict.conflicts?.length ? <ul>{conflict.conflicts.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Quelques informations de la boutique.</p>}
      <div className="sync-conflict-actions">
        <button disabled={busy} type="button" className="landing-primary" onClick={async () => { if (!window.confirm('Garder les valeurs saisies sur cet appareil pour ces informations ? Les ventes des deux appareils restent enregistrées.')) return; setBusy(true); try { await onResolve("local"); } finally { setBusy(false); } }}>
          Garder les valeurs de cet appareil
        </button>
        <button disabled={busy} type="button" className="landing-secondary" onClick={async () => { if (!window.confirm('Garder les valeurs de l’autre appareil pour ces informations ? Les ventes des deux appareils restent enregistrées.')) return; setBusy(true); try { await onResolve("cloud"); } finally { setBusy(false); } }}>
          Garder les valeurs de l’autre appareil
        </button>
      </div>
      <p>Les écritures automatiques sont suspendues pendant votre choix.</p>
      <button type="button" className="outline-button" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(conflict, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'barafort-deux-versions.json'; link.click(); URL.revokeObjectURL(url);
      }}>Télécharger les deux versions</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

