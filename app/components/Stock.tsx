"use client";

import { useState } from "react";
import type { Product } from "../types";
import { money } from "../lib/utils";

type Props = {
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  currency: string;
  onOpenQr: () => void;
};

export function Stock({ products, setProducts, currency, onOpenQr }: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const exportData = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), products }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "barafor-stock.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteProduct = (id: number) => {
    if (!confirm("Supprimer ce produit ?")) return;
    setProducts((list) => list.filter((p) => p.id !== id));
  };

  return (
    <>
      <section className="panel table-panel">
        <div className="section-title">
          <div>
            <p className="eyebrow">{products.length} PRODUITS</p>
            <h2>Inventaire de la boutique</h2>
          </div>
          <div className="header-buttons">
            <button className="outline-button" onClick={onOpenQr}>▦ Imprimer les QR</button>
            <button className="outline-button" onClick={exportData}>
              ↓ Sauvegarder
            </button>
            <button className="solid-button" onClick={() => setAdding(true)}>
              ＋ Ajouter un produit
            </button>
          </div>
        </div>
        <div className="stock-table">
          {products.map((p) => (
            <article key={p.id}>
              <span className="product-emoji">{p.emoji}</span>
              <div className="product-name">
                <b>{p.name}</b>
                <small>
                  {money(p.price, currency)} / {p.unit}
                  {p.cost > 0 && ` · Coût: ${money(p.cost, currency)}`}
                </small>
              </div>
              <span className={p.stock <= p.min ? "warning badge" : "success badge"}>
                {p.stock <= p.min ? "Stock faible" : "En stock"}
              </span>
              <strong>
                {p.stock} {p.unit}
              </strong>
              <div className="stock-actions">
                <button
                  aria-label={`Ajouter du stock pour ${p.name}`}
                  onClick={() =>
                    setProducts((list) =>
                      list.map((x) => (x.id === p.id ? { ...x, stock: x.stock + 5 } : x))
                    )
                  }
                >
                  ＋5
                </button>
                <button
                  aria-label={`Modifier ${p.name}`}
                  className="edit-btn"
                  onClick={() => setEditing(p)}
                >
                  ✎
                </button>
                <button
                  aria-label={`Supprimer ${p.name}`}
                  className="delete-btn"
                  onClick={() => deleteProduct(p.id)}
                >
                  ×
                </button>
              </div>
            </article>
          ))}
          {!products.length && <div className="journal-empty guided-empty"><span>📦</span><b>Votre stock est vide</b><p>Commencez par ajouter le produit que vous vendez le plus souvent.</p><button className="solid-button" onClick={() => setAdding(true)}>Ajouter mon premier produit</button></div>}
        </div>
      </section>

      {adding && (
        <ProductModal
          onClose={() => setAdding(false)}
          currency={currency}
          onSave={(p) => {
            setProducts((list) => [...list, { ...p, id: Date.now(), qrId: crypto.randomUUID() }]);
            setAdding(false);
          }}
        />
      )}

      {editing && (
        <ProductEditModal
          product={editing}
          currency={currency}
          onClose={() => setEditing(null)}
          onSave={(updated) => {
            setProducts((list) =>
              list.map((p) => (p.id === updated.id ? updated : p))
            );
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function ProductModal({
  onClose,
  onSave,
  currency,
}: {
  onClose: () => void;
  onSave: (p: Omit<Product, "id">) => void;
  currency: string;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("pièce");
  const [emoji, setEmoji] = useState("📦");
  const [min, setMin] = useState("");

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="add-product-title"
        onSubmit={(e) => {
          e.preventDefault();
          const stockNum = Number(stock);
          onSave({
            name,
            emoji,
            price: Number(price),
            cost: Number(cost) || 0,
            stock: stockNum,
            min: min ? Number(min) : Math.max(1, Math.ceil(stockNum * 0.2)),
            unit,
          });
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">CATALOGUE</p>
        <h2 id="add-product-title">Ajouter un produit</h2>
        <p className="modal-help">Remplissez les champs dans l’ordre. Le prix de vente et la quantité sont obligatoires.</p>
        <div className="form-row">
          <label>
            Icône
            <input value={emoji} maxLength={3} onChange={(e) => setEmoji(e.target.value)} />
          </label>
          <label>
            Nom
            <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Farine" />
          </label>
        </div>
        <div className="form-row">
          <label>
            Prix de vente ({currency})
            <input required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label>
            Prix d&rsquo;achat ({currency})
            <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Quantité
            <input required type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} />
          </label>
          <label>
            Seuil d&rsquo;alerte
            <input type="number" min="0" value={min} onChange={(e) => setMin(e.target.value)} placeholder="Auto" />
          </label>
        </div>
        <label>
          Unité
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option>pièce</option>
            <option>kg</option>
            <option>litre</option>
            <option>carton</option>
            <option>sac</option>
            <option>lot</option>
          </select>
        </label>
        <button className="confirm" type="submit">
          Créer le produit
        </button>
      </form>
    </div>
  );
}

function ProductEditModal({
  product,
  onClose,
  onSave,
  currency,
}: {
  product: Product;
  onClose: () => void;
  onSave: (p: Product) => void;
  currency: string;
}) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(String(product.price));
  const [cost, setCost] = useState(String(product.cost));
  const [stock, setStock] = useState(String(product.stock));
  const [unit, setUnit] = useState(product.unit);
  const [emoji, setEmoji] = useState(product.emoji);
  const [min, setMin] = useState(String(product.min));

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-product-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            ...product,
            name,
            emoji,
            price: Number(price),
            cost: Number(cost) || 0,
            stock: Number(stock),
            min: Number(min) || 1,
            unit,
          });
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">MODIFIER LE PRODUIT</p>
        <h2 id="edit-product-title">Modifier {product.name}</h2>
        <div className="form-row">
          <label>
            Icône
            <input value={emoji} maxLength={3} onChange={(e) => setEmoji(e.target.value)} />
          </label>
          <label>
            Nom
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Prix de vente ({currency})
            <input required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label>
            Prix d&rsquo;achat ({currency})
            <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Quantité en stock
            <input required type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} />
          </label>
          <label>
            Seuil d&rsquo;alerte
            <input type="number" min="0" value={min} onChange={(e) => setMin(e.target.value)} />
          </label>
        </div>
        <label>
          Unité
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option>pièce</option>
            <option>kg</option>
            <option>litre</option>
            <option>carton</option>
            <option>sac</option>
            <option>lot</option>
          </select>
        </label>
        <button className="confirm" type="submit">
          Enregistrer les modifications
        </button>
      </form>
    </div>
  );
}
