"use client";

import { useState } from "react";
import type { BackupData, Shop, Product, Expense, Receipt, Credit } from "../types";
import { money, todaysRepayments } from "../lib/utils";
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
  // Older sales are no longer on the phone: they are read page by page from the server.
  const [older, setOlder] = useState<Receipt[]>([]);
  const [cursor, setCursor] = useState<{ createdAt: string; id: string } | null | undefined>(undefined);
  const [visible, setVisible] = useState(20);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState("");
  const localIds = new Set(sales.map((sale) => sale.id));
  const history = [...sales, ...older.filter((sale) => !localIds.has(sale.id))];
  const moreAvailable = visible < history.length || cursor !== null;
  const showOlder = async () => {
    if (visible < history.length) { setVisible((count) => count + 20); return; }
    const dated = sales.filter((sale) => sale.createdAt).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const start = cursor ?? (dated[0]?.createdAt ? { createdAt: dated[0].createdAt, id: dated[0].id } : null);
    setLoadingOlder(true); setOlderError("");
    try {
      const query = start ? `?before=${encodeURIComponent(start.createdAt)}&id=${encodeURIComponent(start.id)}` : "";
      const response = await fetch(`/api/sales${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const page = await response.json() as { sales: Receipt[]; next: { createdAt: string; id: string } | null };
      setOlder((rows) => [...rows, ...page.sales.filter((sale) => !rows.some((row) => row.id === sale.id))]);
      setCursor(page.next);
      setVisible((count) => count + 20);
    } catch {
      setOlderError("Historique indisponible sans réseau. Réessayez une fois connecté.");
    } finally { setLoadingOlder(false); }
  };
  const activeSales = dailySales.filter((sale) => !sale.cancelled);
  const revenue = activeSales.reduce((sum, s) => sum + s.total, 0);
  const spent = dailyExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cash = activeSales.filter((sale) => sale.method === "Espèces").reduce((sum, s) => sum + s.total, 0);
  const mobile = activeSales.filter((sale) => sale.method === "Mobile money").reduce((sum, s) => sum + s.total, 0);
  const onCredit = revenue - cash - mobile;
  const repaid = todaysRepayments(credits);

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
          {repaid > 0 && <span>
            <small>Crédits remboursés</small>
            <strong>{money(repaid, currency)}</strong>
          </span>}
          <span>
            <small>Espèces attendues en caisse</small>
            <strong>{money(cash + repaid - spent, currency)}</strong>
          </span>
        </div>
        <small>Les dépenses et les remboursements de crédit du jour sont supposés réglés en espèces.</small>
        <button className="confirm" onClick={onCloseDay}>
          Clôturer et créer la preuve
        </button>
        <small>
          La clôture est ajoutée au journal et ne supprime aucune opération.
        </small>
      </section>

      {canBackupRestore && <details className="panel backup-card quiet-details"><summary>Sauvegarde et restauration</summary>
        <p className="eyebrow">PROTECTION DES DONNÉES</p>
        <h2>Sauvegarde complète</h2>
        <button type="button" onClick={() => {
          const url = URL.createObjectURL(new Blob([exportLegacyArchive()], { type: "application/json" }));
          const link = document.createElement("a"); link.href = url; link.download = "barafor-archives-locales-non-attribuees.json"; link.click(); URL.revokeObjectURL(url);
        }}>Exporter les anciennes données locales non attribuées</button>
        <small>Archive de récupération uniquement. Ces données ne sont jamais chargées dans la boutique actuelle automatiquement.</small>
        <p>
          Conservez une copie portable de votre boutique, catalogue, ventes,
          dépenses et crédits. Les ventes de plus d&rsquo;un mois n&rsquo;y figurent
          pas : elles restent dans l&rsquo;historique en ligne de la boutique.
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
      </details>}

      <section className="panel sales-history">
        <div className="section-title">
          <div>
            <p className="eyebrow">CORRECTIONS TRAÇABLES</p>
            <h2>Dernières ventes</h2>
          </div>
        </div>
        {history.slice(0, visible).map((sale) => (
          <article
            key={sale.id}
            className={sale.cancelled ? "is-cancelled" : ""}
          >
            <div>
              <b>{sale.id}</b>
              <small>
                {sale.date} · {sale.method}
              </small>
              {sale.items.some((item) => item.listPrice !== undefined) && <small className="sale-discount">
                Prix négocié : {sale.items.filter((item) => item.listPrice !== undefined).map((item) => `${item.name} ${money(item.price, currency)} au lieu de ${money(item.listPrice!, currency)}`).join(" ; ")}
              </small>}
            </div>
            <strong>{money(sale.total, currency)}</strong>
            {sale.cancelled ? (
              <span>Annulée</span>
            ) : canCancelSales && localIds.has(sale.id) ? (
              <button onClick={() => onCancel(sale)}>Annuler</button>
            ) : <span>Validée</span>}
          </article>
        ))}
        {!history.length && (
          <div className="journal-empty">Aucune vente enregistrée.</div>
        )}
        {moreAvailable && (
          <button type="button" className="outline-button" disabled={loadingOlder} onClick={() => void showOlder()}>
            {loadingOlder ? "Chargement…" : "Voir des ventes plus anciennes"}
          </button>
        )}
        {olderError && <p className="restore-error">{olderError}</p>}
      </section>
    </div>
  );
}
