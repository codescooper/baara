"use client";

import { useState } from "react";
import type { Product, Cart } from "../types";
import { money, normalizeSearch } from "../lib/utils";

type Props = {
  products: Product[];
  cart: Cart;
  total: number;
  onAdd: (id: number) => string | undefined;
  onChange: (id: number, qty: number) => void;
  onCheckout: (method: string) => void;
  currency: string;
};

export function Cashier({ products, cart, total, onAdd, onChange, onCheckout, currency }: Props) {
  const [method, setMethod] = useState("Espèces");
  const [query, setQuery] = useState("");
  const normalized = normalizeSearch(query);
  const filtered = products.filter((p) =>
    normalizeSearch(p.name).includes(normalized)
  );

  return (
    <div className="cashier-layout">
      <section>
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
        </div>
        <div className="product-grid">
          {filtered.map((p) => (
            <button
              key={p.id}
              className="product-card"
              onClick={() => onAdd(p.id)}
              disabled={!p.stock}
            >
              <span>{p.emoji}</span>
              <b>{p.name}</b>
              <small>{p.stock} en stock</small>
              <strong>{money(p.price, currency)}</strong>
              <i>＋</i>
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
            .map((p) => (
              <article key={p.id}>
                <span>{p.emoji}</span>
                <div>
                  <b>{p.name}</b>
                  <small>{money(p.price, currency)}</small>
                </div>
                <div className="stepper">
                  <button onClick={() => onChange(p.id, cart[p.id] - 1)}>−</button>
                  <b>{cart[p.id]}</b>
                  <button onClick={() => onChange(p.id, cart[p.id] + 1)}>＋</button>
                </div>
              </article>
            ))}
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
            Confirmer la vente <span>→</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
