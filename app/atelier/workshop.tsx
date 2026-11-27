"use client";
import Link from "next/link";
import DeviceInspections from "./device-inspections";
import {useEffect,useRef,useState,type FormEvent} from "react";
import { DevicePicker, MatchingParts, ManualModel, PartsEditor, emptyParts, type PartsData } from "./parts";
import {labels,moves,type Repair,type Status} from "../lib/bej-repairs";


const date=(x:string)=>new Date(x).toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"});
async function api(body?:unknown) {
  const response=await fetch(body ? "/api/bej-reparations" : "/api/bej-reparations?catalog=1",{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error);
  return data;
}
export default function Workshop({shopName,currency}:{shopName:string;currency:string}){
  const money=(x:number)=>x.toLocaleString("fr-FR")+" "+currency;
  const [records,setRecords]=useState<Repair[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("");
  const [partsData,setPartsData] = useState<PartsData>(emptyParts);
  const [deviceModel,setDeviceModel] = useState("");
  const [printing,setPrinting]=useState<Repair|null>(null);
  const lock=useRef(false), tasks=useRef(new Map<string,string>());
  useEffect(()=>{let mounted=true;api().then(d=>{if(mounted) {setRecords(d.repairs);setPartsData(d);}}).catch(e=>{if(mounted)setError(e.message)}).finally(()=>{if(mounted)setLoaded(true)});return()=>{mounted=false}},[]);
  useEffect(()=>{if(!printing)return; const frame=window.requestAnimationFrame(()=>{window.print();setPrinting(null)});return()=>window.cancelAnimationFrame(frame)},[printing]);
  function key(payload:object) {
    const value=JSON.stringify(payload);
    if(!tasks.current.has(value)) tasks.current.set(value,crypto.randomUUID());
    return {value,id:tasks.current.get(value)!};
  }
  async function run(action:()=>Promise<void>){
    if(lock.current) return;
    lock.current=true;setBusy(true);setNotice("");setError("");
    try{await action()}catch(e){setError(e instanceof Error ? e.message : "Action non confirmée.")}finally{setBusy(false);lock.current=false}
  }
  const replace = (r:Repair) => setRecords(old=>[r,...old.filter(x=>x.id!==r.id)]);
  function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();const form=event.currentTarget;const payload={...Object.fromEntries(new FormData(form)),deviceModel};const request=key(payload);
    void run(async()=>{const d=await api({action:"depot",...payload,id:request.id});replace(d.repair);tasks.current.delete(request.value);form.reset();setDeviceModel("");setNotice("Dépôt enregistré. Le code client est disponible.")});
  }
  function update(event:FormEvent<HTMLFormElement>,r:Repair){
    event.preventDefault();const form=event.currentTarget;const fields=new FormData(form);
    const payload={action:"statut",id:r.id,rev:r.rev,status:fields.get("status"),note:fields.get("note"),...(fields.has("amount")?{amount:Number(fields.get("amount"))}:{})};
    const request=key(payload);
    void run(async()=>{const d=await api({...payload,command:request.id});replace(d.repair);tasks.current.delete(request.value);setNotice("Statut enregistré.")});
  }
  const visible=records.filter(r=>(!filter||r.status===filter)&&(!search||[r.device,r.customer,r.reference,r.id].join(" ").toLowerCase().includes(search.trim().toLowerCase())));
  return <>
    <p>Ne saisissez ni mot de passe, ni code de déverrouillage, ni IMEI. Utilisez une référence client, pas ses coordonnées.</p>
    {error&&<p role="alert" className="bej-alert">{error}</p>}{notice&&<p role="status" className="bej-status">{notice}</p>}
    <PartsEditor data={partsData} busy={busy||!loaded} onSave={part=>void run(async()=>{setPartsData(await api({action:"save-part",...part}));setNotice("Compatibilités et rangement enregistrés.");})}/>
    <div className="bej-work">
      <section>
      <form className="bej-form" onSubmit={create}><h2>Nouveau dépôt</h2>
        <DevicePicker catalog={partsData.models} value={deviceModel} onChange={setDeviceModel}/>
        <label>{deviceModel ? "Précision sur l’appareil (facultatif)" : "Appareil"}<input name="device" required={!deviceModel} minLength={deviceModel ? undefined : 2} maxLength={100} placeholder="Ex. Smartphone test"/></label>
        <MatchingParts data={partsData} modelId={deviceModel}/>
        <label>Référence client<input name="customer" required minLength={2} maxLength={100} placeholder="Ex. CLIENT-TEST-01"/></label>
        <label>Référence appareil (facultatif)<input name="reference" maxLength={70} placeholder="Ex. SERIE-TEST-01"/></label>
        <label>Panne et état au dépôt<textarea name="issue" required minLength={3} maxLength={300} placeholder="Ex. écran fissuré, appareil sans chargeur"/></label>
        <button disabled={busy||!loaded}>Enregistrer le dépôt</button>
      </form>
      <ManualModel busy={busy||!loaded} onSave={(brand,model,id)=>void run(async()=>{setPartsData(await api({action:"add-model",brand,model}));setDeviceModel(id);setNotice("Modèle ajouté au catalogue de cette boutique.");})}/>
      </section>
      <section><h2>Dossiers atelier</h2><div className="bej-form"><label>Rechercher<input value={search} onChange={e=>setSearch(e.target.value)} /></label><label>Filtrer par statut<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tous</option>{Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><button disabled={busy} onClick={()=>void run(async()=>{const d=await api();setRecords(d.repairs);setPartsData(d);setNotice("Dossiers et stock actualisés.")})}>Actualiser</button></div>
        <p role="status">{!loaded?"Chargement…":visible.length+" dossier(s)"}</p>
        {visible.map(r=><article key={r.id} className="bej-ticket">
          <h3>{r.device}</h3><p className="bej-status">{labels[r.status]}</p><p>{r.customer}{r.reference&&" · "+r.reference}</p><p>{r.issue}</p>
          <p>Suivi client : <code>{r.token}</code></p>
          <p>Référence du bon : <code>{r.id}</code> · <Link href="/clients-boutique">Registre clients</Link></p>
          <button className="bej-secondary" onClick={()=>setPrinting(r)}>Imprimer le bon de dépôt</button>
          {r.quote!==null&&<p>Devis : {money(r.quote)}</p>}{r.status==="restitue"&&<p>Règlement déclaré : {money(r.paid)} · non intégré à la caisse</p>}
          {r.deviceModel && <MatchingParts data={partsData} modelId={r.deviceModel.id}/>}
          {moves[r.status].length>0&&<Transition key={r.rev} r={r} currency={currency} busy={busy} submit={update}/>}
          <DeviceInspections key={r.rev} id={r.id} closed={moves[r.status].length===0}/>
          <details><summary>Historique ({r.events.length})</summary><ul>{r.events.map(e=><li key={e.command}>{date(e.at)} · {labels[e.status]} · {e.actor}{e.note&&" : "+e.note}</li>)}</ul></details>
        </article>)}
      </section>
    </div>
    {printing&&<div className="bej-print bej-print-active"><h2>{shopName} · Bon de dépôt</h2><p>Justificatif de dépôt, pas une facture</p><p>Référence : {printing.id}</p><p>{printing.device} · {date(printing.created)}</p><p>Code de suivi : {printing.token}</p><p>Saisir le code sur {typeof window !== "undefined" ? window.location.origin : ""}/suivi.</p></div>}
  </>
}
function Transition({r,currency,busy,submit}:{r:Repair;currency:string;busy:boolean;submit:(e:FormEvent<HTMLFormElement>,r:Repair)=>void}){
  const [status,setStatus]=useState<Status>(moves[r.status][0]);
  const prompt = status==="commande" ? "Référence de commande" : status==="pieceRecue" ? "Référence de réception" : status==="reparation" && r.status==="accepte" ? "Pièce disponible ou aucune pièce nécessaire" : ["refuse","irreparable","annule"].includes(status) ? "Motif" : "";
  return <form onSubmit={e=>submit(e,r)}><label>Nouveau statut<select name="status" value={status} onChange={e=>setStatus(e.target.value as Status)}>{moves[r.status].map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>
  {["devis","restitue"].includes(status)&&<label>{(status==="devis"?"Montant du devis":"Montant reçu")+" ("+currency+")"}<input type="number" min={0} max={25000000} step={1} name="amount" required /></label>}
  <label>{prompt||"Note interne (facultatif)"}<input name="note" maxLength={220} required={Boolean(prompt)}/></label>
  <button disabled={busy}>Enregistrer le statut</button></form>
}
