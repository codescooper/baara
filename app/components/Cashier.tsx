"use client";

import { useState } from "react";
import type { Product, Cart } from "../types";
import { money, normalizeSearch } from "../lib/utils";
import { ProductVisual } from "./ProductVisual";
import { QrScannerModal } from "./QrScannerModal";

type Props = {
  products: Product[];
  cart: Cart;
  salePrices: Record<number, number>;
  total: number;
  onAdd: (id: number) => string | undefined;
  onChange: (id: number, qty: number) => void;
  onPriceChange: (id: number, price: number) => boolean;
  onCheckout: (method: string) => void;
  currency: string;
};

function SalePriceEditor({ product, price, currency, onApply }: { product: Product; price: number; currency: string; onApply: (price: number) => boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(price));
  const [error, setError] = useState("");
  const negotiated = price !== product.price;

  if (!editing) return (
    <button
      className={`sale-price-button${negotiated ? " negotiated" : ""}`}
      type="button"
      aria-label={`Modifier le prix de vente de ${product.name}`}
      onClick={() => { setDraft(String(price)); setError(""); setEditing(true); }}
    >
      <span>{negotiated ? "Prix négocié" : "Prix vendu"}</span>
      <b>{money(price, currency)}</b>
      <i>Modifier</i>
    </button>
  );

  const apply = () => {
    const value = Number(draft);
    if (!onApply(value)) {
      setError("Entrez un prix valide supérieur à zéro.");
      return;
    }
    setEditing(false);
    setError("");
  };

  return (
    <div className="sale-price-editor">
      <label>
        Prix réellement vendu ({currency})
        <input
          autoFocus
          aria-label={`Nouveau prix de vente de ${product.name}`}
          type="number"
          inputMode="numeric"
          min="1"
          max="1000000000"
          step="1"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") apply(); }}
        />
      </label>
      <small>Prix du stock : {money(product.price, currency)}. Il ne sera pas modifié.</small>
      {error && <span className="sale-price-error" role="alert">{error}</span>}
      <div>
        <button type="button" onClick={apply}>Appliquer</button>
        <button type="button" onClick={() => { setDraft(String(price)); setError(""); setEditing(false); }}>Annuler</button>
      </div>
    </div>
  );
}

export function Cashier({ products, cart, salePrices, total, onAdd, onChange, onPriceChange, onCheckout, currency }: Props) {
  const [method, setMethod] = useState("Espèces");
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const normalized = normalizeSearch(query);
  const filtered = products.filter((p) =>
    normalizeSearch(p.name).includes(normalized)
  );

  return (
    <div className="cashier-layout">
      <section>
        <div className="page-instructions" role="note"><b>Comment faire une vente ?</b><span>1. Touchez un produit</span><span>2. Modifiez le prix si vous avez négocié</span><span>3. Confirmez la vente</span></div>
        <div className="search-row">
          <label>
            <span>⌕</span>
            <input
              aria-label="Rechercher un produit"
              placeholder="Rechercher un produit…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <small>
              {filtered.length} résultat{filtered.length > 1 ? "s" : ""}
            </small>
          </label>
          <button className="scan-button" type="button" onClick={() => setScanning(true)}>⌗ Scanner un QR</button>
        </div>
        <div className="product-grid">
          {filtered.map((p) => (
            <button
              key={p.id}
              className="product-card"
              type="button"
              onClick={() => onAdd(p.id)}
              disabled={!p.stock}
              aria-label={`${p.name}, ${money(p.price, currency)}, ${p.stock} en stock. Ajouter au panier`}
            >
              <ProductVisual product={p} className="product-card-visual" />
              <span className="product-card-details">
                <b title={p.name}>{p.name}</b>
                <small>{p.stock} en stock</small>
                <span className="product-card-footer">
                  <strong>{money(p.price, currency)}</strong>
                  <i aria-hidden="true">＋</i>
                </span>
              </span>
            </button>
          ))}
          {!filtered.length && (
            <div className="no-results">
              <span>⌕</span>
              <b>Aucun produit trouvé</b>
              <p>Vérifiez le nom ou ajoutez ce produit au catalogue.</p>
              <button onClick={() => setQuery("")}>Effacer la recherche</button>
            </div>
          )}
        </div>
      </section>

      <aside className="cart-panel">
        <div className="section-title">
          <h2>Panier</h2>
          <span>
            {Object.values(cart).reduce((a, b) => a + b, 0)} article(s)
          </span>
        </div>
        <div className="cart-items">
          {products
            .filter((p) => cart[p.id])
            .map((p) => {
              const salePrice = salePrices[p.id] ?? p.price;
              return <article key={p.id}>
                <ProductVisual product={p} className="cart-product-visual" />
                <div className="cart-product-details">
                  <b>{p.name}</b>
                  <SalePriceEditor product={p} price={salePrice} currency={currency} onApply={(price) => onPriceChange(p.id, price)} />
                </div>
                <div className="stepper">
                  <button aria-label={`Retirer une unité de ${p.name}`} onClick={() => onChange(p.id, cart[p.id] - 1)}>−</button>
                  <b>{cart[p.id]}</b>
                  <button aria-label={`Ajouter une unité de ${p.name}`} onClick={() => onChange(p.id, cart[p.id] + 1)}>＋</button>
                </div>
              </article>;
            })}
          {!total && (
            <div className="empty">
              <span>🧺</span>
              <b>Le panier est vide</b>
              <p>Touchez un produit pour l&rsquo;ajouter.</p>
            </div>
          )}
        </div>
        <div className="cart-footer">
          <div className="total">
            <span>Total</span>
            <strong>{money(total, currency)}</strong>
          </div>
          <div className="payment">
            {["Espèces", "Mobile money"].map((m) => (
              <button
                key={m}
                className={method === m ? "active" : ""}
                onClick={() => setMethod(m)}
                aria-pressed={method === m}
              >
                {m === "Espèces" ? "💵" : "📱"} {m === "Espèces" ? "Espèces" : "Mobile"}
              </button>
            ))}
          </div>
          <button
            className="confirm"
            disabled={!total}
            onClick={() => onCheckout(method)}
          >
            {total ? `Confirmer · ${money(total, currency)}` : "Choisissez un produit"} <span>→</span>
          </button>
        </div>
      </aside>
      {scanning && <QrScannerModal products={products} onAdd={onAdd} onClose={() => setScanning(false)} />}
    </div>
  );
}
