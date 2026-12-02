"use client";

import { useState } from "react";
import type { BackupData, Shop, Product, Expense, Receipt, Credit } from "../types";
import { money } from "../lib/utils";
import { parseBackup } from "../lib/backup";

type Props = {
  shop: Shop;
  products: Product[];
  expenses: Expense[];
  sales: Receipt[];
  dailyExpenses: Expense[];
  dailySales: Receipt[];
  credits: Credit[];
  exportLegacyArchive: () => string;
  onRestore: (data: BackupData) => void;
  onUndoRestore: () => void;
  onCancel: (sale: Receipt) => void;
  onCloseDay: () => void;
  currency: string;
  canBackupRestore: boolean;
  canCancelSales: boolean;
};

export function PilotTools({
  shop,
  products,
  expenses,
  sales,
  dailyExpenses,
  dailySales,
  credits,
  exportLegacyArchive,
  onRestore,
  onUndoRestore,
  onCancel,
  onCloseDay,
  currency,
  canBackupRestore,
  canCancelSales,
}: Props) {
  const [error, setError] = useState("");
  const activeSales = dailySales.filter((sale) => !sale.cancelled);
  const revenue = activeSales.reduce((sum, s) => sum + s.total, 0);
  const spent = dailyExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cash = activeSales.filter((sale) => sale.method === "Espèces").reduce((sum, s) => sum + s.total, 0);
  const mobile = activeSales.filter((sale) => sale.method === "Mobile money").reduce((sum, s) => sum + s.total, 0);
  const onCredit = revenue - cash - mobile;

  const download = () => {
    const payload = {
      format: "baara-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      shop,
      products,
      expenses,
      sales,
      credits,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `barafor-${shop.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importFile = (file?: File) => {
    if (!file) return;
    setError("");
    if (file.size > 750_000) { setError('Sauvegarde trop volumineuse (750 Ko maximum).'); return; }
    file
      .text()
      .then((text) => {
        const data = parseBackup(text);
        if (!window.confirm("Restaurer cette sauvegarde remplacera les données actuelles. Une copie avant restauration sera conservée sur cet appareil. Continuer ?")) return;
        onRestore(data);
      })
      .catch((error) => setError(error instanceof Error ? error.message : "La restauration a échoué ; les données actuelles sont conservées."));
  };

  return (
    <div className="tools-grid">
      <section className="closing-card">
        <p className="eyebrow">AUJOURD&rsquo;HUI</p>
        <h2>Clôture de journée</h2>
        <div className="closing-stats">
          <span>
            <small>Ventes nettes</small>
            <strong>{money(revenue, currency)}</strong>
          </span>
          <span>
            <small>Dépenses</small>
            <strong>{money(spent, currency)}</strong>
          </span>
          <span>
            <small>Solde estimé</small>
            <strong>{money(revenue - spent, currency)}</strong>
          </span>
        </div>
        <div className="closing-stats">
          <span>
            <small>Ventes en espèces</small>
            <strong>{money(cash, currency)}</strong>
          </span>
          <span>
            <small>Ventes Mobile money</small>
            <strong>{money(mobile, currency)}</strong>
          </span>
          {onCredit > 0 && <span>
            <small>Ventes à crédit</small>
            <strong>{money(onCredit, currency)}</strong>
          </span>}
          <span>
            <small>Espèces attendues en caisse</small>
            <strong>{money(cash - spent, currency)}</strong>
          </span>
        </div>
        <small>Les dépenses sont supposées payées en espèces ; les remboursements de crédit ne sont pas inclus.</small>
        <button className="confirm" onClick={onCloseDay}>
          Clôturer et créer la preuve
        </button>
        <small>
          La clôture est ajoutée au journal et ne supprime aucune opération.
        </small>
      </section>

      {canBackupRestore && <section className="panel backup-card">
        <p className="eyebrow">PROTECTION DES DONNÉES</p>
        <h2>Sauvegarde complète</h2>
        <button type="button" onClick={() => {
          const url = URL.createObjectURL(new Blob([exportLegacyArchive()], { type: "application/json" }));
          const link = document.createElement("a"); link.href = url; link.download = "barafor-archives-locales-non-attribuees.json"; link.click(); URL.revokeObjectURL(url);
        }}>Exporter les anciennes données locales non attribuées</button>
        <small>Archive de récupération uniquement. Ces données ne sont jamais chargées dans la boutique actuelle automatiquement.</small>
        <p>
          Conservez une copie portable de votre boutique, catalogue, ventes,
          dépenses et crédits.
        </p>
        <button className="solid-button" onClick={download}>
          ↓ Télécharger ma sauvegarde
        </button>
        <label className="restore-button">
          Restaurer un fichier
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }}
          />
        </label>
        <button type="button" className="outline-button" onClick={() => { try { onUndoRestore(); setError(''); } catch (error) { setError(error instanceof Error ? error.message : 'Retour arrière impossible.'); } }}>Revenir avant la dernière restauration</button>
        {error && <p className="restore-error">{error}</p>}
      </section>}

      <section className="panel sales-history">
        <div className="section-title">
          <div>
            <p className="eyebrow">CORRECTIONS TRAÇABLES</p>
            <h2>Dernières ventes</h2>
          </div>
        </div>
        {sales.slice(0, 20).map((sale) => (
          <article
            key={sale.id}
            className={sale.cancelled ? "is-cancelled" : ""}
          >
            <div>
              <b>{sale.id}</b>
              <small>
                {sale.date} · {sale.method}
              </small>
            </div>
            <strong>{money(sale.total, currency)}</strong>
            {sale.cancelled ? (
              <span>Annulée</span>
            ) : canCancelSales ? (
              <button onClick={() => onCancel(sale)}>Annuler</button>
            ) : <span>Validée</span>}
          </article>
        ))}
        {!sales.length && (
          <div className="journal-empty">Aucune vente enregistrée.</div>
        )}
      </section>
    </div>
  );
}
