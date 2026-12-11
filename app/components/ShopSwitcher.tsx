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
    </div>
  );
}
