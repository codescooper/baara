"use client";
import Link from "next/link";
import DeviceInspections from "./device-inspections";
import {useEffect,useRef,useState,type FormEvent} from "react";
import { CategoryChoice, DevicePicker, MatchingParts, PartsEditor, emptyParts, type PartsData } from "./parts";
import type { DeviceCategory } from "../lib/device-catalog";
import "../bej.css";
import QRCode from "qrcode";
import {labels,moves,PART_STATUSES,PAYMENT_METHODS,type Repair,type Status} from "../lib/bej-repairs";
import { QrScannerModal } from "../components/QrScannerModal";
import { workshopScan } from "../lib/qr-codes";


const date=(x:string)=>new Date(x).toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"});
async function api(body?:unknown) {
  const response=await fetch(body ? "/api/bej-reparations" : "/api/bej-reparations?catalog=1",{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error);
  return data;
}
// `focusToken` comes from a deposit slip scanned elsewhere (the checkout): its file opens once loaded.
export default function Workshop({shopName,currency,focusToken,onFocused}:{shopName:string;currency:string;focusToken?:string;onFocused?:()=>void}){
  const money=(x:number)=>x.toLocaleString("fr-FR")+" "+currency;
  const [records,setRecords]=useState<Repair[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("");
  const [partsData,setPartsData] = useState<PartsData>(emptyParts);
  const [deviceModel,setDeviceModel] = useState(""),[formKey,setFormKey]=useState(0),[category,setCategory]=useState<DeviceCategory>("mobile");
  const [printing,setPrinting]=useState<{repair:Repair;qr:string}|null>(null),[scanning,setScanning]=useState(false);
  const lock=useRef(false), tasks=useRef(new Map<string,string>());
  useEffect(()=>{let mounted=true;api().then(d=>{if(mounted) {setRecords(d.repairs);setPartsData(d);}}).catch(e=>{if(mounted)setError(e.message)}).finally(()=>{if(mounted)setLoaded(true)});return()=>{mounted=false}},[]);
  useEffect(()=>{if(!printing)return; const frame=window.requestAnimationFrame(()=>{window.print();setPrinting(null)});return()=>window.cancelAnimationFrame(frame)},[printing]);
  // The tracking code travels in the address fragment: it never reaches a server log.
  const trackingUrl=(r:Repair)=>window.location.origin+"/suivi#"+r.token;
  function print(r:Repair){
    QRCode.toDataURL(trackingUrl(r),{errorCorrectionLevel:"M",margin:1,width:180}).then(qr=>setPrinting({repair:r,qr})).catch(()=>setPrinting({repair:r,qr:""}));
  }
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
  // A scanned deposit slip narrows the list to its file, whatever the current filter.
  function openFile(id:string){setFilter("");setSearch(id);setError("");setNotice("Dossier "+id+" ouvert depuis le bon de dépôt.");}
  useEffect(()=>{
    if(!focusToken||!loaded)return;
    const found=records.find(r=>r.token.toLowerCase()===focusToken.toLowerCase());
    void Promise.resolve().then(()=>{if(found)openFile(found.id);else setError("Ce bon de dépôt n’appartient pas à cet atelier.");onFocused?.();});
  },[focusToken,loaded,records,onFocused]);
  const replace = (r:Repair) => setRecords(old=>[r,...old.filter(x=>x.id!==r.id)]);
  function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();const form=event.currentTarget;const payload={...Object.fromEntries(new FormData(form)),deviceModel,category};const request=key(payload);
    void run(async()=>{const d=await api({action:"depot",...payload,id:request.id});replace(d.repair);tasks.current.delete(request.value);form.reset();setDeviceModel("");setFormKey(k=>k+1);setNotice("Dépôt enregistré. Le code client est disponible.")});
  }
  function update(event:FormEvent<HTMLFormElement>,r:Repair){
    event.preventDefault();const form=event.currentTarget;const fields=new FormData(form);
    const payload={action:"statut",id:r.id,rev:r.rev,status:fields.get("status"),note:fields.get("note"),...(fields.has("amount")?{amount:Number(fields.get("amount"))}:{}),...(fields.has("method")?{method:fields.get("method")}:{})};
    const request=key(payload);
    void run(async()=>{const d=await api({...payload,command:request.id});replace(d.repair);tasks.current.delete(request.value);setNotice(d.repair.sale?"Appareil restitué. Le règlement est enregistré en caisse ("+d.repair.sale.method+").":"Statut enregistré.")});
  }
  function takePart(event:FormEvent<HTMLFormElement>,r:Repair){
    event.preventDefault();const fields=new FormData(event.currentTarget);
    const payload={action:"piece",id:r.id,rev:r.rev,productId:Number(fields.get("productId")),qty:Number(fields.get("qty"))};
    const request=key(payload);
    void run(async()=>{const d=await api({...payload,command:request.id});replace(d.repair);tasks.current.delete(request.value);
      if(d.stock)setPartsData(old=>({...old,products:old.products.map(p=>p.id===d.stock.id?{...p,stock:d.stock.stock}:p)}));
      setNotice("Pièce sortie du stock et rattachée au dossier.")});
  }
  // Adds a missing brand/model to the shop's catalogue from the picker itself.
  async function addModel(brand:string,model:string,kind:DeviceCategory){
    setError("");
    try{setPartsData(await api({action:"add-model",brand,model,category:kind}));setNotice("« "+brand+" "+model+" » ajouté au catalogue de cette boutique.");}
    catch(e){setError(e instanceof Error?e.message:"Modèle non ajouté.");throw e;}
  }
  const counts=records.reduce<Record<string,number>>((all,r)=>({...all,[r.status]:(all[r.status]||0)+1}),{});
  const open=records.filter(r=>moves[r.status].length>0).length;
  const customers=[...new Set(records.map(r=>r.customer))].slice(0,100);
  const visible=records.filter(r=>(!filter||(filter==="__open"?moves[r.status].length>0:r.status===filter))&&(!search||[r.device,r.customer,r.reference,r.id].join(" ").toLowerCase().includes(search.trim().toLowerCase())));
  return <>
    <p>Ne saisissez ni mot de passe, ni code de déverrouillage, ni IMEI. Utilisez une référence client, pas ses coordonnées.</p>
    {error&&<p role="alert" className="bej-alert">{error}</p>}{notice&&<p role="status" className="bej-status">{notice}</p>}
    <PartsEditor data={partsData} busy={busy||!loaded} onAddModel={addModel} onSave={part=>void run(async()=>{setPartsData(await api({action:"save-part",...part}));setNotice("Compatibilités et rangement enregistrés.");})}/>
    <div className="bej-work">
      <section>
      <form className="bej-form" onSubmit={create}><h2>Nouveau dépôt</h2>
        <CategoryChoice value={category} onChange={next=>{setCategory(next);setDeviceModel("");}}/>
        <DevicePicker key={"depot-"+category+formKey} catalog={partsData.models} category={category} value={deviceModel} onChange={setDeviceModel} onAdd={(brand,model)=>addModel(brand,model,category)} busy={busy||!loaded}/>
        <label>{deviceModel ? "Précision sur l’appareil (facultatif)" : "Appareil"}<input name="device" required={!deviceModel} minLength={deviceModel ? undefined : 2} maxLength={100} placeholder={category==="ordinateur" ? "Ex. Portable 15 pouces gris" : "Ex. Smartphone test"}/></label>
        <MatchingParts data={partsData} modelId={deviceModel}/>
        <label>Référence client<input name="customer" required minLength={2} maxLength={100} list="bej-customers" autoComplete="off" placeholder="Choisir un client existant ou saisir une nouvelle référence"/></label>
        <datalist id="bej-customers">{customers.map(c=><option key={c} value={c}/>)}</datalist>
        <label>Référence appareil (facultatif)<input name="reference" maxLength={70} placeholder="Ex. SERIE-TEST-01"/></label>
        <label>Panne et état au dépôt<textarea name="issue" required minLength={3} maxLength={300} placeholder="Ex. écran fissuré, appareil sans chargeur"/></label>
        <button disabled={busy||!loaded}>Enregistrer le dépôt</button>
      </form>
      </section>
      <section><h2>Dossiers atelier</h2><div className="bej-form bej-toolbar"><label>Rechercher<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Appareil, client, référence…"/></label>
        <div className="bej-chips" role="group" aria-label="Filtrer par statut"><button type="button" className="bej-chip" aria-pressed={!filter} onClick={()=>setFilter("")}>Tous · {records.length}</button><button type="button" className="bej-chip" aria-pressed={filter==="__open"} onClick={()=>setFilter("__open")}>En cours · {open}</button>{Object.entries(labels).filter(([k])=>counts[k]).map(([k,l])=><button type="button" key={k} className="bej-chip" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{l} · {counts[k]}</button>)}</div>
        <label className="bej-sr">Filtrer par statut<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tous</option><option value="__open">En cours</option>{Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><button type="button" className="bej-secondary" disabled={!loaded} onClick={()=>setScanning(true)}>Scanner un bon de dépôt</button><button type="button" className="bej-secondary" disabled={busy} onClick={()=>void run(async()=>{const d=await api();setRecords(d.repairs);setPartsData(d);setNotice("Dossiers et stock actualisés.")})}>Actualiser</button></div>
        <p role="status">{!loaded?"Chargement…":visible.length+" dossier(s)"}</p>
        {visible.map(r=><article key={r.id} className="bej-ticket">
          <h3>{(r.category ?? r.deviceModel?.category) && <span aria-hidden="true" title={(r.category ?? r.deviceModel?.category)==="ordinateur" ? "Ordinateur" : "Mobile"}>{(r.category ?? r.deviceModel?.category)==="ordinateur" ? "💻 " : "📱 "}</span>}{r.device}</h3><p className={"bej-badge bej-badge-"+(moves[r.status].length?(r.status==="pret"?"ready":"open"):"closed")}>{labels[r.status]}</p><p className="bej-meta">Déposé le {date(r.created)}</p><p>{r.customer}{r.reference&&" · "+r.reference}</p><p>{r.issue}</p>
          <p>Suivi client : <code>{r.token}</code></p>
          <p>Référence du bon : <code>{r.id}</code> · <Link href="/clients-boutique">Registre clients</Link></p>
          <div className="bej-inline"><button type="button" className="bej-secondary" onClick={()=>print(r)}>Imprimer le bon de dépôt</button><button type="button" className="bej-secondary" onClick={()=>void navigator.clipboard?.writeText(trackingUrl(r)).then(()=>setNotice("Lien de suivi copié : envoyez-le au client."),()=>setError("Copie impossible : notez le code de suivi."))}>Copier le lien de suivi</button></div>
          {r.quote!==null&&<p>Devis : {money(r.quote)}</p>}{r.sale?<p>Encaissé en caisse : {money(r.sale.amount)} · {r.sale.method} · reçu {r.sale.id}</p>:r.status==="restitue"&&r.paid>0&&<p>Règlement déclaré : {money(r.paid)} · non intégré à la caisse</p>}
          {(r.parts||[]).length>0&&<div><p>Pièces utilisées :</p><ul>{r.parts!.map(p=><li key={p.command}>{p.name} × {p.qty} · {p.actor} · {date(p.at)}</li>)}</ul></div>}
          {PART_STATUSES.includes(r.status)&&<PartUse key={"p"+r.rev} r={r} products={partsData.products} busy={busy} submit={takePart}/>}
          {r.deviceModel && <MatchingParts data={partsData} modelId={r.deviceModel.id}/>}
          {moves[r.status].length>0&&<Transition key={"t"+r.rev} r={r} currency={currency} busy={busy} submit={update}/>}
          <DeviceInspections key={"i"+r.rev} id={r.id} closed={moves[r.status].length===0}/>
          <details><summary>Historique ({r.events.length})</summary><ul>{r.events.map(e=><li key={e.command}>{date(e.at)} · {labels[e.status]} · {e.actor}{e.note&&" : "+e.note}</li>)}</ul></details>
        </article>)}
      </section>
    </div>
    {scanning&&<QrScannerModal eyebrow="ATELIER" title="Scanner un bon de dépôt" hint="Placez le QR du bon de dépôt dans le cadre." manualLabel="Ouvrir" doneLabel="Fermer"
      onCode={code=>workshopScan(code,records,openFile)} onClose={()=>setScanning(false)}/>}
    {printing&&<div className="bej-print bej-print-active"><h2>{shopName} · Bon de dépôt</h2><p>Justificatif de dépôt, pas une facture</p><p>Référence : {printing.repair.id}</p><p>{printing.repair.device} · {date(printing.repair.created)}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL, printed as is */}
      {printing.qr&&<img src={printing.qr} width={150} height={150} alt="QR de suivi de la réparation"/>}
      <p>Scannez le QR pour suivre la réparation, ou saisissez le code sur {window.location.origin}/suivi.</p><p>Code de suivi : {printing.repair.token}</p></div>}
  </>
}
function Transition({r,currency,busy,submit}:{r:Repair;currency:string;busy:boolean;submit:(e:FormEvent<HTMLFormElement>,r:Repair)=>void}){
  const [status,setStatus]=useState<Status>(moves[r.status][0]);
  const prompt = status==="commande" ? "Référence de commande" : status==="pieceRecue" ? "Référence de réception" : status==="reparation" && r.status==="accepte" ? "Pièce disponible ou aucune pièce nécessaire" : ["refuse","irreparable","annule"].includes(status) ? "Motif" : "";
  return <form onSubmit={e=>submit(e,r)}><label>Nouveau statut<select name="status" value={status} onChange={e=>setStatus(e.target.value as Status)}>{moves[r.status].map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>
  {["devis","restitue"].includes(status)&&<label>{(status==="devis"?"Montant du devis":"Montant reçu")+" ("+currency+")"}<input type="number" min={0} max={25000000} step={1} name="amount" required defaultValue={status==="restitue"&&r.quote!==null?r.quote:undefined} /></label>}
  {status==="restitue"&&<label>Mode de règlement (enregistré en caisse)<select name="method" defaultValue={PAYMENT_METHODS[0]}>{PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}</select></label>}
  <label>{prompt||"Note interne (facultatif)"}<input name="note" maxLength={220} required={Boolean(prompt)}/></label>
  <button disabled={busy}>Enregistrer le statut</button></form>
}
function PartUse({r,products,busy,submit}:{r:Repair;products:PartsData["products"];busy:boolean;submit:(e:FormEvent<HTMLFormElement>,r:Repair)=>void}){
  const available=products.filter(p=>p.stock>0);
  if(!available.length)return <p>Aucune pièce en stock. Ajoutez-la dans Stock pour pouvoir la sortir ici.</p>;
  return <form onSubmit={e=>submit(e,r)}><label>Pièce utilisée (sort du stock)<select name="productId" required>{available.map(p=><option key={p.id} value={p.id}>{p.name} · {p.stock} en stock</option>)}</select></label>
    <label>Quantité<input type="number" name="qty" min={1} max={20} step={1} defaultValue={1} required/></label>
    <button disabled={busy}>Sortir la pièce du stock</button></form>
}
