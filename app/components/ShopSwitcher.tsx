"use client";

import { useEffect, useState } from "react";
import { readApiJson } from "../lib/http";
import type { Product } from "../types";

type ShopEntry = { id: string; name: string; role: string; primary: boolean };
type ShopList = { shops: ShopEntry[]; activeId: string | null; maxShops: number };

// Multi-boutiques (lot 1): pick the active shop or open a new one. Each shop keeps its
// own copy on this phone (the local storage is already split by shop), so switching never
// mixes stock, sales or cash, and unsent work stays with its shop until it is sent.
// `compact` (top bar) shows only the shop picker, and only once there are two shops, so
// a single-shop owner's screens do not change. The full panel sits in the team view.
export function ShopSwitcher({ online, compact = false, products = [] }: { online: boolean; compact?: boolean; products?: Product[] }) {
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
      {!compact && ownedCount >= 2 && list.activeId && list.shops.some((shop) => shop.id === list.activeId && shop.role === "owner") && (
        <StockTransfer online={online} fromId={list.activeId} targets={list.shops.filter((shop) => shop.role === "owner" && shop.id !== list.activeId)} products={products} />
      )}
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

// Multi-boutiques (lot 4): send stock from the open shop to another of the owner's shops.
// The server checks the stock it holds, moves it in both shops at once and writes both
// journals; this phone then reloads to merge the move with anything not yet sent.
function StockTransfer({ online, fromId, targets, products }: { online: boolean; fromId: string; targets: ShopEntry[]; products: Product[] }) {
  const [to, setTo] = useState(targets[0]?.id || "");
  const [productId, setProductId] = useState<number | "">("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [transferId] = useState(() => crypto.randomUUID());
  const available = products.filter((product) => product.stock > 0);
  const product = available.find((entry) => entry.id === productId);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!product) return;
    setBusy(true); setMessage("");
    try {
      await readApiJson(await fetch("/api/shops/transfer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: fromId, to, productId: product.id, qty: Number(qty.replace(",", ".")), transferId }) }));
      // Reload: the shop's copy changed on the server, this phone merges it on start.
      window.location.reload();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Transfert impossible.");
      setBusy(false);
    }
  };
  if (!targets.length) return null;
  return (
    <form className="stock-transfer" onSubmit={submit}>
      <h3>Transférer du stock</h3>
      <p>Le stock sort de ce magasin et entre dans l’autre ; les deux journaux le notent.</p>
      <label><span>Produit</span>
        <select aria-label="Produit à transférer" value={productId} onChange={(event) => setProductId(event.target.value ? Number(event.target.value) : "")} required>
          <option value="">Choisir…</option>
          {available.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.stock} {entry.unit})</option>)}
        </select>
      </label>
      <label><span>Quantité</span><input aria-label="Quantité à transférer" inputMode="decimal" value={qty} onChange={(event) => setQty(event.target.value)} required /></label>
      <label><span>Vers</span>
        <select aria-label="Magasin de destination" value={to} onChange={(event) => setTo(event.target.value)}>
          {targets.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
        </select>
      </label>
      <button type="submit" disabled={busy || !online || !product}>Transférer</button>
      {message && <small role="alert">{message}</small>}
    </form>
  );
}