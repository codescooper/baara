"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { normalizeSearch } from "../lib/utils";

export type ProductMediaMode = "emoji" | "photo";

const ICONS = [
  ["📦", "colis produit divers"], ["🍅", "tomate légume"], ["🥕", "carotte légume"], ["🧅", "oignon légume"], ["🥔", "pomme terre"], ["🌶️", "piment"], ["🍌", "banane fruit"], ["🍍", "ananas fruit"], ["🥭", "mangue fruit"], ["🍊", "orange fruit"],
  ["🍚", "riz céréale"], ["🌽", "maïs"], ["🥖", "pain boulangerie"], ["🥚", "oeuf"], ["🥩", "viande"], ["🐟", "poisson"], ["🍗", "poulet"], ["🥛", "lait"], ["🧃", "jus boisson"], ["💧", "eau"],
  ["🥤", "boisson"], ["☕", "café"], ["🫖", "thé"], ["🧂", "sel épice"], ["🫙", "huile sauce"], ["🥫", "conserve"], ["🍪", "biscuit"], ["🍬", "bonbon"], ["🍫", "chocolat"], ["🧁", "gâteau"],
  ["🧼", "savon hygiène"], ["🧴", "flacon lotion"], ["🪥", "brosse dent"], ["🧻", "papier toilette"], ["🧹", "balai ménage"], ["🧽", "éponge ménage"], ["👕", "vêtement chemise"], ["👗", "robe vêtement"], ["👟", "chaussure"], ["👜", "sac mode"],
  ["📱", "téléphone électronique"], ["🔌", "chargeur câble"], ["💡", "ampoule"], ["🔋", "pile batterie"], ["✏️", "crayon école"], ["📒", "cahier école"], ["🧸", "jouet"], ["💊", "médicament pharmacie"], ["🛠️", "outil bricolage"], ["🎁", "cadeau"],
] as const;

export function ProductMediaPicker({ mode, onModeChange, emoji, onEmojiChange, currentImageUrl, file, onFileChange }: {
  mode: ProductMediaMode;
  onModeChange: (mode: ProductMediaMode) => void;
  emoji: string;
  onEmojiChange: (emoji: string) => void;
  currentImageUrl?: string;
  file: File | null;
  onFileChange: (file: File | null) => void;
}) {
  const [query, setQuery] = useState("");
  const preview = useMemo(() => file ? URL.createObjectURL(file) : currentImageUrl || "", [file, currentImageUrl]);
  useEffect(() => {
    if (!preview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);
  const filtered = useMemo(() => {
    const value = normalizeSearch(query);
    return ICONS.filter(([icon, words]) => normalizeSearch(`${icon} ${words}`).includes(value));
  }, [query]);

  return <fieldset className="product-media-picker">
    <legend>Image du produit</legend>
    <div className="media-tabs" role="group" aria-label="Type d’image">
      <button type="button" className={mode === "emoji" ? "active" : ""} aria-pressed={mode === "emoji"} onClick={() => onModeChange("emoji")}>🙂 Choisir un smiley</button>
      <button type="button" className={mode === "photo" ? "active" : ""} aria-pressed={mode === "photo"} onClick={() => onModeChange("photo")}>📷 Mettre une photo</button>
    </div>
    {mode === "emoji" ? <>
      <label className="emoji-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Chercher : tomate, savon…" aria-label="Rechercher un smiley" /></label>
      <div className="emoji-grid" role="listbox" aria-label="Smileys disponibles">
        {filtered.map(([icon, words]) => <button key={icon} type="button" title={words} aria-label={`Choisir ${words}`} aria-pressed={emoji === icon} className={emoji === icon ? "selected" : ""} onClick={() => onEmojiChange(icon)}>{icon}</button>)}
      </div>
      {!filtered.length && <small className="media-hint">Aucun smiley trouvé. Essayez un autre mot.</small>}
    </> : <div className="photo-picker">
      {preview ? <div className="photo-preview"><Image unoptimized src={preview} alt="Aperçu du produit" width={180} height={180} /></div> : <span className="photo-placeholder">📷</span>}
      <label className="photo-upload">{preview ? "Changer la photo" : "Choisir une photo"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => onFileChange(event.target.files?.[0] || null)} /></label>
      {preview && <button type="button" className="remove-photo" onClick={() => onFileChange(null)}>Retirer la photo</button>}
      <small className="media-hint">La photo est allégée automatiquement pour économiser vos données.</small>
    </div>}
  </fieldset>;
}
