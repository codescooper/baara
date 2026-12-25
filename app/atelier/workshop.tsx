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
import { Modal } from "../components/Modal";
import { Icon } from "../components/Icon";
import { normalizeSearch } from "../lib/utils";


// The quote is accepted and the device not handed back yet: this money is still to come.
const TO_COLLECT:Status[]=["accepte","piece","commande","pieceRecue","reparation","controle","pret"];
const isOpen=(r:Repair)=>moves[r.status].length>0;
const day=(x:string)=>new Date(x).toLocaleDateString("fr-FR",{timeZone:"Africa/Abidjan",day:"numeric",month:"short"});
const date=(x:string)=>new Date(x).toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"});
async function api(body?:unknown) {
  const response=await fetch(body ? "/api/bej-reparations" : "/api/bej-reparations?catalog=1",{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error);
  return data;
}
// `focusToken` comes from a deposit slip scanned elsewhere (the checkout): its file opens once loaded.
export default function Workshop({shopName,currency,initialFilter,startDeposit=false,focusToken,onFocused}:{shopName:string;currency:string;initialFilter?:string;startDeposit?:boolean;focusToken?:string;onFocused?:()=>void}){
  const money=(x:number)=>x.toLocaleString("fr-FR")+" "+currency;
  const [records,setRecords]=useState<Repair[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState(initialFilter||"__open");
  const [openId,setOpenId]=useState<string|null>(null),[panel,setPanel]=useState<"deposit"|"parts"|null>(startDeposit?"deposit":null);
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
  // Each window starts without the message of the one before.
  function show(next:"deposit"|"parts"|null){setNotice("");setError("");setPanel(next);}
  function openDossier(id:string|null){setNotice("");setError("");setOpenId(id);}
  function openFile(id:string){setPanel(null);setOpenId(id);setError("");setNotice("Dossier "+id+" ouvert depuis le bon de dépôt.");}
  useEffect(()=>{
    if(!focusToken||!loaded)return;
    const found=records.find(r=>r.token.toLowerCase()===focusToken.toLowerCase());
    void Promise.resolve().then(()=>{if(found)openFile(found.id);else setError("Ce bon de dépôt n’appartient pas à cet atelier.");onFocused?.();});
  },[focusToken,loaded,records,onFocused]);
  const replace = (r:Repair) => setRecords(old=>[r,...old.filter(x=>x.id!==r.id)]);
  function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();const form=event.currentTarget;const payload={...Object.fromEntries(new FormData(form)),deviceModel,category};const request=key(payload);
    void run(async()=>{const d=await api({action:"depot",...payload,id:request.id});replace(d.repair);tasks.current.delete(request.value);form.reset();setDeviceModel("");setFormKey(k=>k+1);setPanel(null);setOpenId(d.repair.id);setNotice("Dépôt enregistré. Le code client est disponible.")});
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
  const open=records.filter(isOpen), closed=records.filter(r=>!isOpen(r));
  const history=filter==="__closed";
  const customers=[...new Set(records.map(r=>r.customer))].slice(0,100);
  const query=normalizeSearch(search);
  // A search looks everywhere: the person rarely knows whether the file is closed.
  const visible=records.filter(r=>query?normalizeSearch([r.device,r.customer,r.reference,r.id,r.token].join(" ")).includes(query):filter==="__open"?isOpen(r):history?!isOpen(r):r.status===filter);
  const current=records.find(r=>r.id===openId);
  const count=(status:Status)=>records.filter(r=>r.status===status).length;
  const toCollect=open.filter(r=>TO_COLLECT.includes(r.status)).reduce((sum,r)=>sum+(r.quote??0),0);
  const messages=<>{error&&<p role="alert" className="bej-alert">{error}</p>}{notice&&<p role="status" className="bej-status">{notice}</p>}</>;
  const inWindow=Boolean(panel||current);
  const card=(key:string,label:string,value:number)=><button type="button" className="bej-card" aria-pressed={!query&&filter===key} onClick={()=>{setSearch("");setFilter(key);}}><span>{label}</span><strong>{loaded?value:"…"}</strong></button>;
  return <>
    <div className="bej-top">
      <button type="button" className="bej-main" onClick={()=>show("deposit")}><Icon name="plus"/> Nouveau dépôt</button>
      <button type="button" className="bej-secondary" disabled={!loaded} onClick={()=>setScanning(true)}><Icon name="scan"/> Scanner un bon de dépôt</button>
      <button type="button" className="bej-secondary" onClick={()=>show("parts")}><Icon name="box"/> Pièces et rangements</button>
    </div>
    {!inWindow&&messages}
    <div className="bej-board">
      {card("__open","En cours",open.length)}{card("devis","Devis en attente",count("devis"))}{card("pret","Prêts au retrait",count("pret"))}
      <p className="bej-card is-total"><span>À encaisser</span><strong>{loaded?money(toCollect):"…"}</strong></p>
    </div>
    <section className="bej-list" aria-label="Dossiers atelier">
      <div className="bej-list-head">
        <div className="section-tabs" role="group" aria-label="Dossiers affichés"><button type="button" aria-pressed={!history} onClick={()=>setFilter("__open")}>En cours · {open.length}</button><button type="button" aria-pressed={history} onClick={()=>setFilter("__closed")}>Historique · {closed.length}</button></div>
        <label className="bej-search"><Icon name="search"/><input type="search" aria-label="Rechercher" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Appareil, client, référence…"/></label>
      </div>
      {filter in labels&&!query&&<p className="bej-filter">{labels[filter as Status]} <button type="button" className="bej-link" onClick={()=>setFilter("__open")}>Tout afficher</button></p>}
      {!loaded&&<p role="status">Chargement…</p>}
      {loaded&&!visible.length&&<p className="bej-empty" role="status">{query?"Aucun dossier ne correspond à cette recherche.":history?"Les appareils restitués apparaîtront ici.":records.length?"Aucun dossier dans cette liste.":"Aucun appareil en réparation. Commencez par « Nouveau dépôt »."}</p>}
      {visible.map(r=><button type="button" key={r.id} className="bej-row" onClick={()=>openDossier(r.id)}>
        <span className="bej-row-icon"><Icon name={(r.category??r.deviceModel?.category)==="ordinateur"?"laptop":"phone"}/></span>
        <span className="bej-row-main"><b>{r.device}</b><small>{r.customer} · {r.issue}</small></span>
        <span className={"bej-badge "+badge(r)}>{labels[r.status]}</span>
        <span className="bej-row-side">{r.quote!==null&&<b>{money(r.quote)}</b>}<small>{day(r.created)}</small></span>
      </button>)}
    </section>
    <p className="bej-foot"><button type="button" className="bej-link" disabled={busy} onClick={()=>void run(async()=>{const d=await api();setRecords(d.repairs);setPartsData(d);setNotice("Dossiers et stock actualisés.")})}>Actualiser</button> · <Link href="/suivi">Page de suivi pour les clients ↗</Link></p>

    {panel==="deposit"&&<Modal title="Nouveau dépôt" guard onClose={()=>show(null)}>
      {messages}
      <form className="bej-sheet-form" onSubmit={create}>
        <CategoryChoice value={category} onChange={next=>{setCategory(next);setDeviceModel("");}}/>
        <DevicePicker key={"depot-"+category+formKey} catalog={partsData.models} category={category} value={deviceModel} onChange={setDeviceModel} onAdd={(brand,model)=>addModel(brand,model,category)} busy={busy||!loaded}/>
        <label>{deviceModel ? "Précision sur l’appareil (facultatif)" : "Appareil"}<input name="device" required={!deviceModel} minLength={deviceModel ? undefined : 2} maxLength={100} placeholder={category==="ordinateur" ? "Ex. Portable 15 pouces gris" : "Ex. Smartphone noir"}/></label>
        {deviceModel&&<MatchingParts data={partsData} modelId={deviceModel}/>}
        <label>Référence client<input name="customer" required minLength={2} maxLength={100} list="bej-customers" autoComplete="off" placeholder="Client existant ou nouveau"/></label>
        <datalist id="bej-customers">{customers.map(c=><option key={c} value={c}/>)}</datalist>
        <label>Panne et état au dépôt<textarea name="issue" required minLength={3} maxLength={300} placeholder="Ex. écran fissuré, appareil sans chargeur"/></label>
        <label>Référence appareil (facultatif)<input name="reference" maxLength={70} placeholder="Ex. SERIE-TEST-01"/></label>
        <p className="bej-meta">Ne saisissez ni mot de passe, ni code de déverrouillage, ni IMEI.</p>
        <button disabled={busy||!loaded}>Enregistrer le dépôt</button>
      </form>
    </Modal>}

    {panel==="parts"&&<Modal title="Pièces et rangements" onClose={()=>show(null)}>
      {messages}
      <PartsEditor data={partsData} busy={busy||!loaded} onAddModel={addModel} onSave={part=>void run(async()=>{setPartsData(await api({action:"save-part",...part}));setNotice("Compatibilités et rangement enregistrés.");})}/>
    </Modal>}

    {current&&<Modal key={current.id} title={current.device} className="bej-ticket" onClose={()=>openDossier(null)}>
      <Dossier r={current} money={money}/>
      {messages}
      {isOpen(current)&&<section className="bej-step"><h3>Étape suivante</h3><Transition key={"t"+current.rev} r={current} currency={currency} busy={busy} submit={update}/></section>}
      <section><h3>Suivi du client</h3>
        <p>Suivi client : <code>{current.token}</code></p>
        <div className="bej-inline"><button type="button" className="bej-secondary" onClick={()=>print(current)}>Imprimer le bon de dépôt</button><button type="button" className="bej-secondary" onClick={()=>void navigator.clipboard?.writeText(trackingUrl(current)).then(()=>setNotice("Lien de suivi copié : envoyez-le au client."),()=>setError("Copie impossible : notez le code de suivi."))}>Copier le lien de suivi</button></div>
        <p className="bej-meta">Référence du bon : <code>{current.id}</code></p>
      </section>
      {((current.parts||[]).length>0||PART_STATUSES.includes(current.status)||current.deviceModel)&&<section><h3>Pièces</h3>
        {(current.parts||[]).length>0&&<ul>{current.parts!.map(p=><li key={p.command}>{p.name} × {p.qty} · {p.actor} · {date(p.at)}</li>)}</ul>}
        {PART_STATUSES.includes(current.status)&&<PartUse key={"p"+current.rev} r={current} products={partsData.products} busy={busy} submit={takePart}/>}
        {current.deviceModel&&<MatchingParts data={partsData} modelId={current.deviceModel.id}/>}
      </section>}
      <DeviceInspections key={"i"+current.rev} id={current.id} closed={!isOpen(current)}/>
      <details><summary>Historique ({current.events.length})</summary><ul>{current.events.map(e=><li key={e.command}>{date(e.at)} · {labels[e.status]} · {e.actor}{e.note&&" : "+e.note}</li>)}</ul></details>
    </Modal>}
    {scanning&&<QrScannerModal eyebrow="ATELIER" title="Scanner un bon de dépôt" hint="Placez le QR du bon de dépôt dans le cadre." manualLabel="Ouvrir" doneLabel="Fermer"
      onCode={code=>workshopScan(code,records,openFile)} onClose={()=>setScanning(false)}/>}
    {printing&&<div className="bej-print bej-print-active"><h2>{shopName} · Bon de dépôt</h2><p>Justificatif de dépôt, pas une facture</p><p>Référence : {printing.repair.id}</p><p>{printing.repair.device} · {date(printing.repair.created)}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL, printed as is */}
      {printing.qr&&<img src={printing.qr} width={150} height={150} alt="QR de suivi de la réparation"/>}
      <p>Scannez le QR pour suivre la réparation, ou saisissez le code sur {window.location.origin}/suivi.</p><p>Code de suivi : {printing.repair.token}</p></div>}
  </>
}
const badge=(r:Repair)=>"bej-badge-"+(isOpen(r)?(r.status==="pret"?"ready":"open"):"closed");
function Dossier({r,money}:{r:Repair;money:(x:number)=>string}){
  return <div className="bej-summary">
    <p className={"bej-badge "+badge(r)}>{labels[r.status]}</p>
    <dl>
      <div><dt>Client</dt><dd>{r.customer}</dd></div>
      <div><dt>Déposé le</dt><dd>{date(r.created)}</dd></div>
      {r.quote!==null&&<div><dt>Devis</dt><dd>{money(r.quote)}</dd></div>}
      {r.reference&&<div><dt>Référence appareil</dt><dd>{r.reference}</dd></div>}
      <div className="is-wide"><dt>Panne</dt><dd>{r.issue}</dd></div>
    </dl>
    {r.sale?<p>Encaissé en caisse : {money(r.sale.amount)} · {r.sale.method} · reçu {r.sale.id}</p>:r.status==="restitue"&&r.paid>0&&<p>Règlement déclaré : {money(r.paid)} · non intégré à la caisse</p>}
  </div>;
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
