"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { DEVICE_CATEGORIES, type DeviceCategory } from "../lib/device-catalog";
import { compatibleParts, labelKey, modelKey, type DeviceModel, type WorkshopPart, type WorkshopProduct } from "../lib/workshop-models";

export type PartsData = { models: DeviceModel[]; products: WorkshopProduct[]; parts: WorkshopPart[] };
export const emptyParts: PartsData = { models: [], products: [], parts: [] };
// Brand then model, each one a search field: type a few letters, pick a suggestion, or add
// what is missing in one tap (the shop's own catalogue). The model field only suggests the
// models of the chosen brand. `value` is the chosen model id ("" while nothing is chosen).
export function CategoryChoice({ value, onChange, label = "Type d’appareil" }: { value: DeviceCategory; onChange: (value: DeviceCategory) => void; label?: string }) {
  return <div className="bej-category" role="radiogroup" aria-label={label}>
    {DEVICE_CATEGORIES.map(item=><button type="button" key={item.id} role="radio" aria-checked={value===item.id} className="bej-category-item" onClick={()=>onChange(item.id)}>
      <span aria-hidden="true">{item.id==="mobile" ? "📱" : "💻"}</span><b>{item.label}</b><small>{item.hint}</small>
    </button>)}
  </div>;
}

export function DevicePicker({ catalog: all, category, value, onChange, onAdd, prefix = "", busy = false }: {
  catalog: DeviceModel[]; category?: DeviceCategory; value: string; onChange: (value:string) => void;
  onAdd?: (brand: string, model: string) => Promise<void>; prefix?: string; busy?: boolean;
}) {
  const catalog = category ? all.filter(pair=>pair.category===category) : all;
  const chosen = all.find(pair=>pair.id===value);
  const [brandText,setBrandText] = useState(chosen?.brand ?? "");
  const [modelText,setModelText] = useState(chosen?.model ?? "");
  const [open,setOpen] = useState<"brand"|"model"|null>(null);
  const uid = useId();
  const brands = [...new Map(catalog.map(pair=>[labelKey(pair.brand),pair.brand])).values()];
  const brandKey = labelKey(brandText);
  const knownBrand = brands.find(name=>labelKey(name)===brandKey);
  const brandMatches = brands.filter(name=>labelKey(name).includes(brandKey)).slice(0,8);
  const models = catalog.filter(pair=>labelKey(pair.brand)===brandKey);
  const modelKeyText = labelKey(modelText);
  const words = modelKeyText.split(" ").filter(Boolean);
  const modelMatches = models.filter(pair=>words.every(word=>labelKey(pair.model).includes(word))).slice(0,8);
  const exactModel = models.find(pair=>labelKey(pair.model)===modelKeyText);
  const canAdd = Boolean(onAdd) && brandText.trim().length>0 && modelText.trim().length>0 && !exactModel;
  const pickBrand = (name:string) => { setBrandText(name); setModelText(""); onChange(""); setOpen("model"); };
  const pickModel = (pair:DeviceModel) => { setBrandText(pair.brand); setModelText(pair.model); onChange(pair.id); setOpen(null); };
  const add = async () => {
    if (!onAdd || !canAdd) return;
    const brand = knownBrand ?? brandText.trim(), model = modelText.trim();
    await onAdd(brand, model);
    setBrandText(brand); setModelText(model); onChange(modelKey(brand, model)); setOpen(null);
  };
  return <div className="bej-device" onBlur={e=>{ if(!e.currentTarget.contains(e.relatedTarget as Node|null)) setOpen(null); }}>
    <div className="bej-combo">
      <label>{prefix}Marque de l’appareil
        <input value={brandText} autoComplete="off" disabled={busy && !all.length} placeholder={busy && !all.length ? "Chargement du catalogue…" : category==="ordinateur" ? "Ex. HP, Dell, Lenovo…" : "Ex. Samsung, Tecno, Apple…"} role="combobox" aria-controls={uid+"b"} aria-expanded={open==="brand"} aria-autocomplete="list"
          onFocus={()=>setOpen("brand")}
          onChange={e=>{ setBrandText(e.target.value); setModelText(""); onChange(""); setOpen("brand"); }}/>
      </label>
      {open==="brand" && <ul id={uid+"b"} onMouseDown={e=>e.preventDefault()} className="bej-suggest" role="listbox" aria-label={prefix+"Marques proposées"}>
        {brandMatches.map(name=><li key={name}><button type="button" role="option" aria-selected={name===knownBrand} className="bej-suggest-item" onClick={()=>pickBrand(name)}>{name}</button></li>)}
        {brandText.trim() && !knownBrand && <li className="bej-suggest-note">Nouvelle marque « {brandText.trim()} » : saisissez le modèle pour l’ajouter.</li>}
      </ul>}
    </div>
    <div className="bej-combo">
      <label>{prefix}Modèle de l’appareil
        <input value={modelText} autoComplete="off" disabled={!brandText.trim()} placeholder={knownBrand ? "Ex. "+(models[0]?.model ?? "modèle") : "Choisissez d’abord la marque"} role="combobox" aria-controls={uid+"m"} aria-expanded={open==="model"} aria-autocomplete="list"
          onFocus={()=>setOpen("model")}
          onChange={e=>{ setModelText(e.target.value); const exact=models.find(pair=>labelKey(pair.model)===labelKey(e.target.value)); onChange(exact?.id ?? ""); setOpen("model"); }}
          onKeyDown={e=>{ if(e.key==="Enter"){ e.preventDefault(); if(exactModel) pickModel(exactModel); else if(modelMatches.length===1 && modelText.trim()) pickModel(modelMatches[0]); else void add(); } }}/>
      </label>
      {open==="model" && brandText.trim() && <ul id={uid+"m"} onMouseDown={e=>e.preventDefault()} className="bej-suggest" role="listbox" aria-label={prefix+"Modèles proposés"}>
        {modelMatches.map(pair=><li key={pair.id}><button type="button" role="option" aria-selected={pair.id===value} className="bej-suggest-item" onClick={()=>pickModel(pair)}>{pair.model}</button></li>)}
        {canAdd && <li><button type="button" className="bej-suggest-item bej-suggest-add" disabled={busy} onClick={()=>void add()}>+ Ajouter « {(knownBrand ?? brandText.trim())+" "+modelText.trim()} »</button></li>}
        {!modelMatches.length && !canAdd && <li className="bej-suggest-note">{models.length ? "Tapez le nom du modèle." : "Aucun modèle connu pour cette marque : tapez-le pour l’ajouter."}</li>}
      </ul>}
    </div>
    {value && chosen && <p className="bej-device-chosen" role="status">✓ {chosen.brand} {chosen.model}</p>}
  </div>;
}

export function MatchingParts({ data, modelId }: { data: PartsData; modelId: string }) {
  if (!modelId) return null;
  const matches = compatibleParts(data.products,data.parts,modelId);
  return <div className="bej-compatible">
    <h4>Pièces compatibles en stock</h4>
    {matches.length ? <ul>{matches.map(part=><li key={part.id}>
      <strong>{part.name}</strong> · {part.stock > 0 ? part.stock + " disponible(s)" : "Rupture de stock"} · {part.location || "Rangement non renseigné"}
    </li>)}</ul> : <p>Aucune compatibilité renseignée pour ce modèle.</p>}
    <small>Dernier stock synchronisé. Confirmez la référence physique de la pièce avant montage.</small>
  </div>;
}

export function PartsEditor({ data, busy, onSave, onAddModel }: { data: PartsData; busy: boolean; onSave:(part: WorkshopPart)=>void; onAddModel?: (brand: string, model: string, category: DeviceCategory) => Promise<void> }) {
  const [chosen,setChosen] = useState("");
  const product = data.products.find(item=>String(item.id)===chosen);
  const part = data.parts.find(item=>item.productId===product?.id);
  return <details className="bej-form bej-parts">
    <summary>Configurer les pièces et leurs rangements</summary>
    <p>Sélectionnez un article déjà créé dans le <Link href="/boutique?view=stock">stock de la boutique</Link>. Une pièce peut servir à plusieurs modèles : son stock reste unique.</p>
    <label>Article de stock<select value={chosen} onChange={e=>setChosen(e.target.value)}>
      <option value="">Choisir un article</option>
      {data.products.map(item=><option key={item.id} value={item.id}>{item.name} · #{item.id} · {item.stock} en stock</option>)}
    </select></label>
    {product&&<PartEditorForm key={product.id+":"+(part?.revision??0)} current={part??{productId:product.id,location:"",models:[],revision:0}} catalog={data.models} busy={busy} onSave={onSave} onAddModel={onAddModel}/>}
    {!data.products.length&&<p>Aucun article synchronisé disponible. Créez un article dans Stock, puis actualisez l’atelier.</p>}
  </details>;
}
function PartEditorForm({ current, catalog, busy, onSave, onAddModel }: {current:WorkshopPart;catalog:DeviceModel[];busy:boolean;onSave:(part:WorkshopPart)=>void;onAddModel?:(brand:string,model:string,category:DeviceCategory)=>Promise<void>}){
  const [category,setCategory] = useState<DeviceCategory>("mobile");
  const [location,setLocation] = useState(current.location);
  const [links,setLinks] = useState(current.models);
  const [candidate,setCandidate] = useState("");
  return <form onSubmit={e=>{e.preventDefault();onSave({...current,location,models:links});}}>
    <label>Rangement de la pièce<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={100} placeholder="Ex. Armoire B, tiroir 3"/></label>
    <CategoryChoice value={category} onChange={next=>{setCategory(next);setCandidate("");}} label="Pièce : type d’appareil"/>
    <DevicePicker key={category+links.length} catalog={catalog} category={category} value={candidate} onChange={setCandidate} onAdd={onAddModel ? (brand,model)=>onAddModel(brand,model,category) : undefined} busy={busy} prefix="Pièce : "/>
    <button type="button" className="bej-secondary" disabled={!candidate||links.includes(candidate)||links.length>=30} onClick={()=>{setLinks([...links,candidate]);setCandidate("");}}>Associer le modèle</button>
    {links.length>0&&<ul aria-label="Modèles compatibles déclarés">{links.map(id=>{
      const entry=catalog.find(item=>item.id===id);
      const text=entry ? entry.brand+" "+entry.model : "Modèle indisponible";
      return <li key={id}>{text} <button type="button" className="bej-secondary" aria-label={"Retirer "+text} onClick={()=>setLinks(links.filter(link=>link!==id))}>Retirer</button></li>;
    })}</ul>}
    <button disabled={busy}>Enregistrer la pièce</button>
  </form>;
}
