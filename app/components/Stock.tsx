"use client";

import { useState } from "react";
import type { Product } from "../types";
import { money } from "../lib/utils";
import { ProductMediaPicker, type ProductMediaMode } from "./ProductMediaPicker";
import { ProductVisual } from "./ProductVisual";
import { deleteProductImage, uploadProductImage } from "../lib/product-images";

type Props = {
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  currency: string;
  onOpenQr: () => void;
  showCost: boolean;
  canAdjustStock: boolean;
  canManageCatalog: boolean;
  canManageQr: boolean;
};

export function Stock({ products, setProducts, currency, onOpenQr, showCost, canAdjustStock, canManageCatalog, canManageQr }: Props) {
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
    const product = products.find((item) => item.id === id);
    setProducts((list) => list.filter((p) => p.id !== id));
    void deleteProductImage(product?.imageUrl);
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
            {canManageQr && <button className="outline-button" onClick={onOpenQr}>▦ Imprimer les QR</button>}
            <button className="outline-button" onClick={exportData}>
              ↓ Sauvegarder
            </button>
            {canManageCatalog && <button className="solid-button" onClick={() => setAdding(true)}>
              ＋ Ajouter un produit
            </button>}
          </div>
        </div>
        <div className="stock-table">
          {products.map((p) => (
            <article key={p.id}>
              <ProductVisual product={p} />
              <div className="product-name">
                <b>{p.name}</b>
                <small>
                  {money(p.price, currency)} / {p.unit}
                  {showCost && p.cost > 0 && ` · Coût: ${money(p.cost, currency)}`}
                </small>
              </div>
              <span className={p.stock <= p.min ? "warning badge" : "success badge"}>
                {p.stock <= p.min ? "Stock faible" : "En stock"}
              </span>
              <strong>
                {p.stock} {p.unit}
              </strong>
              <div className="stock-actions">
                {canAdjustStock && <button
                  aria-label={`Ajouter du stock pour ${p.name}`}
                  onClick={() =>
                    setProducts((list) =>
                      list.map((x) => (x.id === p.id ? { ...x, stock: x.stock + 5 } : x))
                    )
                  }
                >
                  ＋5
                </button>}
                {canManageCatalog && <button
                  aria-label={`Modifier ${p.name}`}
                  className="edit-btn"
                  onClick={() => setEditing(p)}
                >
                  ✎
                </button>}
                {canManageCatalog && <button
                  aria-label={`Supprimer ${p.name}`}
                  className="delete-btn"
                  onClick={() => deleteProduct(p.id)}
                >
                  ×
                </button>}
              </div>
            </article>
          ))}
          {!products.length && <div className="journal-empty guided-empty"><span>📦</span><b>Votre stock est vide</b><p>{canManageCatalog ? "Commencez par ajouter le produit que vous vendez le plus souvent." : "Demandez au propriétaire ou au responsable d’ajouter les produits."}</p>{canManageCatalog && <button className="solid-button" onClick={() => setAdding(true)}>Ajouter mon premier produit</button>}</div>}
        </div>
      </section>

      {adding && (
        <ProductModal
          onClose={() => setAdding(false)}
          currency={currency}
          showCost={showCost}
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
          showCost={showCost}
          onClose={() => setEditing(null)}
          onSave={(updated) => {
            if (editing.imageUrl && editing.imageUrl !== updated.imageUrl) void deleteProductImage(editing.imageUrl);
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
  showCost,
}: {
  onClose: () => void;
  onSave: (p: Omit<Product, "id">) => void;
  currency: string;
  showCost: boolean;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("pièce");
  const [emoji, setEmoji] = useState("📦");
  const [mediaMode, setMediaMode] = useState<ProductMediaMode>("emoji");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [min, setMin] = useState("");

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="add-product-title"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setSaving(true);
          try {
            if (mediaMode === "photo" && !photoFile) throw new Error("Choisissez une photo ou revenez aux smileys.");
            const imageUrl = mediaMode === "photo" && photoFile ? await uploadProductImage(photoFile) : undefined;
            const stockNum = Number(stock);
            onSave({ name, emoji, imageUrl, price: Number(price), cost: Number(cost) || 0, stock: stockNum, min: min ? Number(min) : Math.max(1, Math.ceil(stockNum * 0.2)), unit });
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer ce produit.");
            setSaving(false);
          }
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">CATALOGUE</p>
        <h2 id="add-product-title">Ajouter un produit</h2>
        <p className="modal-help">Remplissez les champs dans l’ordre. Le prix de vente et la quantité sont obligatoires.</p>
        <label>Nom du produit<input autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Farine" /></label>
        <ProductMediaPicker mode={mediaMode} onModeChange={setMediaMode} emoji={emoji} onEmojiChange={setEmoji} file={photoFile} onFileChange={setPhotoFile} />
        <div className="form-row">
          <label>
            Prix de vente ({currency})
            <input required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          {showCost && <label>
            Prix d&rsquo;achat ({currency})
            <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} />
          </label>}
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
        {error && <p className="media-error" role="alert">{error}</p>}
        <button className="confirm" type="submit" disabled={saving}>
          {saving ? "Enregistrement…" : "Créer le produit"}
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
  showCost,
}: {
  product: Product;
  onClose: () => void;
  onSave: (p: Product) => void;
  currency: string;
  showCost: boolean;
}) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(String(product.price));
  const [cost, setCost] = useState(String(product.cost));
  const [stock, setStock] = useState(String(product.stock));
  const [unit, setUnit] = useState(product.unit);
  const [emoji, setEmoji] = useState(product.emoji);
  const [mediaMode, setMediaMode] = useState<ProductMediaMode>(product.imageUrl ? "photo" : "emoji");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [min, setMin] = useState(String(product.min));

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-product-title"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setSaving(true);
          try {
            let imageUrl = mediaMode === "photo" && !imageRemoved ? product.imageUrl : undefined;
            if (mediaMode === "photo" && photoFile) imageUrl = await uploadProductImage(photoFile);
            if (mediaMode === "photo" && !imageUrl) throw new Error("Choisissez une photo ou revenez aux smileys.");
            onSave({ ...product, name, emoji, imageUrl, price: Number(price), cost: Number(cost) || 0, stock: Number(stock), min: Number(min) || 1, unit });
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer les modifications.");
            setSaving(false);
          }
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">MODIFIER LE PRODUIT</p>
        <h2 id="edit-product-title">Modifier {product.name}</h2>
        <label>Nom du produit<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <ProductMediaPicker
          mode={mediaMode}
          onModeChange={(next) => { setMediaMode(next); if (next === "emoji") setImageRemoved(true); }}
          emoji={emoji}
          onEmojiChange={setEmoji}
          currentImageUrl={imageRemoved ? undefined : product.imageUrl}
          file={photoFile}
          onFileChange={(next) => { setPhotoFile(next); setImageRemoved(!next); }}
        />
        <div className="form-row">
          <label>
            Prix de vente ({currency})
            <input required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          {showCost && <label>
            Prix d&rsquo;achat ({currency})
            <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} />
          </label>}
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
        {error && <p className="media-error" role="alert">{error}</p>}
        <button className="confirm" type="submit" disabled={saving}>
          {saving ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </form>
    </div>
  );
}
