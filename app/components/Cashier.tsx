"use client";

import { useEffect, useRef, useState } from "react";
import type { Product, Cart } from "../types";
import { isDivisible, money, normalizeSearch } from "../lib/utils";
import { ProductVisual } from "./ProductVisual";
import { QrScannerModal } from "./QrScannerModal";
import { cashierScan } from "../lib/qr-codes";

type Props = {
  products: Product[];
  cart: Cart;
  salePrices: Record<number, number>;
  total: number;
  onAdd: (id: number) => string | undefined;
  onChange: (id: number, qty: number) => void;
  onPriceChange: (id: number, price: number) => boolean;
  onCheckout: (method: string, credit?: { customer: string; phone: string }) => void;
  currency: string;
  /** The three steps are explained until the first sale is made. */
  showHelp?: boolean;
  canSellOnCredit?: boolean;
  // Present when this member can open the workshop: a scanned deposit slip opens its file.
  onOpenRepair?: (token: string) => void;
};

function SalePriceEditor({ product, price, currency, onApply, onEditing }: { product: Product; price: number; currency: string; onApply: (price: number) => boolean; onEditing: (editing: boolean) => void }) {
  const [editing, setEditing] = useState(false);
  // An open editor holds back the sale: a typed price must be applied or cancelled first.
  const notify = useRef(onEditing);
  useEffect(() => { notify.current = onEditing; });
  useEffect(() => { notify.current(editing); }, [editing]);
  useEffect(() => () => notify.current(false), []);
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

export function Cashier({ products, cart, salePrices, total, onAdd, onChange, onPriceChange, onCheckout, currency, showHelp = false, canSellOnCredit = false, onOpenRepair }: Props) {
  const [method, setMethod] = useState("Espèces");
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const onCredit = method === "Crédit";
  const creditMissing = onCredit && customer.trim().length < 2;
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const [openEditors, setOpenEditors] = useState<Record<number, boolean>>({});
  const pricePending = Object.values(openEditors).some(Boolean);
  const normalized = normalizeSearch(query);
  const filtered = products.filter((p) =>
    normalizeSearch(p.name).includes(normalized)
  );

  return (
    <div className="cashier-layout">
      <section>
        {showHelp && <div className="page-instructions" role="note"><b>Comment faire une vente ?</b><span>1. Touchez un produit</span><span>2. Modifiez le prix si vous avez négocié</span><span>3. Confirmez la vente</span></div>}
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
              disabled={p.stock <= 0}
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
                  <SalePriceEditor product={p} price={salePrice} currency={currency} onApply={(price) => onPriceChange(p.id, price)} onEditing={(open) => setOpenEditors((current) => current[p.id] === open ? current : { ...current, [p.id]: open })} />
                </div>
                <div className="stepper">
                  <button aria-label={`Retirer une unité de ${p.name}`} onClick={() => onChange(p.id, cart[p.id] - 1)}>−</button>
                  {isDivisible(p.unit)
                    ? <QuantityInput label={`Quantité de ${p.name} en ${p.unit}`} value={cart[p.id]} onCommit={(qty) => onChange(p.id, qty)} />
                    : <b>{cart[p.id]}</b>}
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
            {["Espèces", "Mobile money", ...(canSellOnCredit ? ["Crédit"] : [])].map((m) => (
              <button
                key={m}
                className={method === m ? "active" : ""}
                onClick={() => setMethod(m)}
                aria-pressed={method === m}
              >
                {m === "Espèces" ? "💵 Espèces" : m === "Crédit" ? "📒 Crédit" : "📱 Mobile"}
              </button>
            ))}
          </div>
          {onCredit && (
            <div className="credit-sale-fields">
              <label>
                Nom du client
                <input value={customer} onChange={(event) => setCustomer(event.target.value)} maxLength={80} autoComplete="off" />
              </label>
              <label>
                Téléphone (facultatif)
                <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" maxLength={30} autoComplete="off" />
              </label>
              <small>La vente retire le stock et le montant est ajouté aux crédits clients.</small>
            </div>
          )}
          <button
            className="confirm"
            disabled={!total || pricePending || creditMissing}
            onClick={() => {
              onCheckout(method, onCredit ? { customer: customer.trim(), phone: phone.trim() } : undefined);
              setCustomer(""); setPhone("");
            }}
          >
            {pricePending ? "Appliquez ou annulez le prix modifié" : creditMissing && total ? "Indiquez le nom du client" : total ? `Confirmer · ${money(total, currency)}` : "Choisissez un produit"} <span>→</span>
          </button>
        </div>
      </aside>
      {scanning && <QrScannerModal eyebrow="CAISSE RAPIDE" title="Scanner un produit" hint="Placez le QR du produit dans le cadre." manualLabel="Ajouter" doneLabel="Voir mon panier"
        onCode={(code) => cashierScan(code, products, onAdd, onOpenRepair)} onClose={() => setScanning(false)} />}
    </div>
  );
}

// Weight / volume (AUDIT P1-12): typing "0,5" passes through "0" and "0,": the line only
// changes on a positive number, and leaving the field empty or at zero removes it.
function QuantityInput({ label, value, onCommit }: { label: string; value: number; onCommit: (qty: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (text: string) => Number(text.replace(",", "."));
  return <input className="stepper-qty" aria-label={label} inputMode="decimal" value={draft ?? String(value).replace(".", ",")}
    onChange={(event) => { const text = event.target.value; setDraft(text); const qty = parse(text); if (Number.isFinite(qty) && qty > 0) onCommit(qty); }}
    onBlur={() => { if (draft !== null) { const qty = parse(draft); if (!Number.isFinite(qty) || qty <= 0) onCommit(0); } setDraft(null); }} />;
}
