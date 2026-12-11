"use client";

import { useEffect, useState } from "react";
import { readApiJson } from "../lib/http";

type ShopEntry = { id: string; name: string; role: string; primary: boolean };
type ShopList = { shops: ShopEntry[]; activeId: string | null; maxShops: number };

// Multi-boutiques (lot 1): pick the active shop or open a new one. Each shop keeps its
// own copy on this phone (the local storage is already split by shop), so switching never
// mixes stock, sales or cash, and unsent work stays with its shop until it is sent.
// `compact` (top bar) shows only the shop picker, and only once there are two shops, so
// a single-shop owner's screens do not change. The full panel sits in the team view.
export function ShopSwitcher({ online, compact = false }: { online: boolean; compact?: boolean }) {
  const [list, setList] = useState<ShopList | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetch("/api/shops", { cache: "no-store" })
      .then((response) => readApiJson<ShopList>(response))
      .then((data) => { if (alive) setList(data); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [online]);

  if (!list) return null;
  const ownsAShop = list.shops.some((shop) => shop.role === "owner");
  const ownedCount = list.shops.filter((shop) => shop.role === "owner").length;
  if (list.shops.length < 2 && (compact || !ownsAShop)) return null;

  const open = async (shopId: string) => {
    if (shopId === list.activeId) return;
    setBusy(true); setError("");
    try {
      await readApiJson(await fetch("/api/shops", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ shopId }) }));
      // A full reload: the whole app restarts on the chosen shop's own copy.
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d’ouvrir cette boutique.");
      setBusy(false);
    }
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await readApiJson(await fetch("/api/shops", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) }));
      // A full reload: the whole app restarts on the chosen shop's own copy.
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de créer la boutique.");
      setBusy(false);
    }
  };

  return (
    <div className={compact ? "shop-switcher is-compact" : "shop-switcher panel"}>
      {!compact && <h2>Mes boutiques</h2>}
      {!compact && <p>Chaque boutique a son stock, ses ventes, sa caisse, son atelier et son équipe. Changer de boutique ne mélange rien.</p>}
      <label>
        <span>Boutique</span>
        <select aria-label="Changer de boutique" value={list.activeId || ""} disabled={busy || !online} onChange={(event) => void open(event.target.value)}>
          {list.shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}{shop.role === "owner" ? "" : " (équipe)"}</option>)}
        </select>
      </label>
      {!compact && ownsAShop && ownedCount < list.maxShops && !creating && (
        <button type="button" className="shop-switcher-add" disabled={!online} onClick={() => setCreating(true)}>+ Nouvelle boutique</button>
      )}
      {creating && (
        <form onSubmit={create} className="shop-switcher-form">
          <input aria-label="Nom de la nouvelle boutique" placeholder="Ex. : Boutique Yopougon" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} required minLength={2} />
          <button type="submit" disabled={busy}>Créer</button>
          <button type="button" onClick={() => { setCreating(false); setError(""); }}>Annuler</button>
        </form>
      )}
      {error && <small role="alert">{error}</small>}
      {!compact && ownedCount >= 2 && <ShopsOverview online={online} activeId={list.activeId} onOpen={(shopId) => void open(shopId)} />}
    </div>
  );
}

type Overview = { id: string; name: string; currency: string; salesCount: number; salesTotal: number; cashTotal: number; creditDue: number; repairsOpen: number; repairsReady: number; lowStock: number; lastSync: string | null };

// Multi-boutiques (lot 3): the owner's shops side by side, as the server last received
// them. A phone that has not synced yet is not counted: the last sync time says so.
function ShopsOverview({ online, activeId, onOpen }: { online: boolean; activeId: string | null; onOpen: (shopId: string) => void }) {
  const [rows, setRows] = useState<Overview[] | null>(null);
  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetch("/api/shops/overview", { cache: "no-store" })
      .then((response) => readApiJson<{ shops: Overview[] }>(response))
      .then((data) => { if (alive) setRows(data.shops); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [online]);
  if (!rows) return null;
  const money = (value: number, currency: string) => `${value.toLocaleString("fr-FR")} ${currency}`;
  const since = (value: string | null) => value ? new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "jamais";
  return (
    <div className="shops-overview">
      <h3>Aujourd’hui dans vos magasins</h3>
      <div className="shops-overview-table" role="table" aria-label="Vue d’ensemble des magasins">
        <div role="row" className="shops-overview-head">
          <span role="columnheader">Magasin</span><span role="columnheader">Ventes</span><span role="columnheader">Dont espèces</span><span role="columnheader">Crédits à encaisser</span><span role="columnheader">Réparations</span><span role="columnheader">Stock bas</span>
        </div>
        {rows.map((row) => (
          <button type="button" role="row" key={row.id} className={row.id === activeId ? "is-active" : ""} onClick={() => onOpen(row.id)} aria-label={`Ouvrir ${row.name}`}>
            <span role="cell"><b>{row.name}</b><small>Synchro : {since(row.lastSync)}</small></span>
            <span role="cell" data-label="Ventes">{money(row.salesTotal, row.currency)}<small>{row.salesCount} vente{row.salesCount > 1 ? "s" : ""}</small></span>
            <span role="cell" data-label="Dont espèces">{money(row.cashTotal, row.currency)}</span>
            <span role="cell" data-label="Crédits à encaisser">{money(row.creditDue, row.currency)}</span>
            <span role="cell" data-label="Réparations">{row.repairsOpen} en cours<small>{row.repairsReady} prête{row.repairsReady > 1 ? "s" : ""} au retrait</small></span>
            <span role="cell" data-label="Stock bas" className={row.lowStock ? "is-alert" : ""}>{row.lowStock} produit{row.lowStock > 1 ? "s" : ""}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
