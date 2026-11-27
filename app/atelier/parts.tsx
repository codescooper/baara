"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { compatibleParts, labelKey, modelKey, type DeviceModel, type WorkshopPart, type WorkshopProduct } from "../lib/workshop-models";

export type PartsData = { models: DeviceModel[]; products: WorkshopProduct[]; parts: WorkshopPart[] };
export const emptyParts: PartsData = { models: [], products: [], parts: [] };
export function DevicePicker({ catalog, value, onChange, prefix = "" }: {
  catalog: DeviceModel[]; value: string; onChange: (value:string) => void; prefix?: string;
}) {
  const [selectedBrand,setBrand] = useState("");
  const brands = [...new Map(catalog.map(pair=>[labelKey(pair.brand),pair.brand]))];
  const brand = value ? labelKey(catalog.find(pair=>pair.id===value)?.brand ?? "") : selectedBrand;
  return <div className="bej-device">
    <label>{prefix}Marque de l’appareil<select value={brand} onChange={e=>{setBrand(e.target.value);onChange("");}}>
      <option value="">Choisir une marque</option>
      {brands.map(([key,name])=><option key={key} value={key}>{name}</option>)}
    </select></label>
    <label>{prefix}Modèle de l’appareil<select value={value} onChange={e=>onChange(e.target.value)} disabled={!brand}>
      <option value="">Choisir un modèle</option>
      {catalog.filter(pair=>labelKey(pair.brand)===brand).map(pair=><option value={pair.id} key={pair.id}>{pair.model}</option>)}
    </select></label>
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

export function ManualModel({ onSave, busy }: {onSave: (brand: string, model: string, id: string)=>void; busy:boolean}) {
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const brand=String(fields.get("brand")), model=String(fields.get("model"));
    onSave(brand,model,modelKey(brand,model));
  }
  return <details className="bej-model-add">
    <summary>Ajouter une marque ou un modèle absent</summary>
    <form className="bej-form" onSubmit={submit}>
      <p>Le modèle ajouté apparaît uniquement dans cette boutique.</p>
      <label>Nouvelle marque ou marque existante<input name="brand" required maxLength={60} placeholder="Ex. Samsung"/></label>
      <label>Nouveau modèle<input name="model" required maxLength={80} placeholder="Ex. Galaxy A26 5G"/></label>
      <button disabled={busy}>Ajouter le modèle</button>
    </form>
  </details>;
}

export function PartsEditor({ data, busy, onSave }: { data: PartsData; busy: boolean; onSave:(part: WorkshopPart)=>void }) {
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
    {product&&<PartEditorForm key={product.id+":"+(part?.revision??0)} current={part??{productId:product.id,location:"",models:[],revision:0}} catalog={data.models} busy={busy} onSave={onSave}/>}
    {!data.products.length&&<p>Aucun article synchronisé disponible. Créez un article dans Stock, puis actualisez l’atelier.</p>}
  </details>;
}
function PartEditorForm({ current, catalog, busy, onSave }: {current:WorkshopPart;catalog:DeviceModel[];busy:boolean;onSave:(part:WorkshopPart)=>void}){
  const [location,setLocation] = useState(current.location);
  const [links,setLinks] = useState(current.models);
  const [candidate,setCandidate] = useState("");
  return <form onSubmit={e=>{e.preventDefault();onSave({...current,location,models:links});}}>
    <label>Rangement de la pièce<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={100} placeholder="Ex. Armoire B, tiroir 3"/></label>
    <DevicePicker catalog={catalog} value={candidate} onChange={setCandidate} prefix="Pièce : "/>
    <button type="button" className="bej-secondary" disabled={!candidate||links.includes(candidate)||links.length>=30} onClick={()=>{setLinks([...links,candidate]);setCandidate("");}}>Associer le modèle</button>
    {links.length>0&&<ul aria-label="Modèles compatibles déclarés">{links.map(id=>{
      const entry=catalog.find(item=>item.id===id);
      const text=entry ? entry.brand+" "+entry.model : "Modèle indisponible";
      return <li key={id}>{text} <button type="button" className="bej-secondary" aria-label={"Retirer "+text} onClick={()=>setLinks(links.filter(link=>link!==id))}>Retirer</button></li>;
    })}</ul>}
    <button disabled={busy}>Enregistrer la pièce</button>
  </form>;
}
