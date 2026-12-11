"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {readApiJson} from "../lib/http";
import {money,EXPENSE_CATEGORIES,formatEventDate} from "../lib/utils";
import {shopIdFromScope} from "../lib/sync";
import {shopDay} from "../lib/backdated-expense";

type Row={id:string;shop_name?:string;occurred_on:string;recorded_at:string;label:string;category:string;amount:number;currency:string;reason:string;status:"draft"|"pending"|"approved"|"rejected";reviewed_at?:string;review_note?:string};
type Data={rows:Row[];totals?:{occurred_on:string;currency:string;amount:number}[]};
const empty:Data={rows:[]};
const url="/api/backdated-expenses";
const statusLabel={draft:"À soumettre pour validation",pending:"En attente de validation",approved:"Approuvée",rejected:"Refusée"};
const frenchDay=(date:string)=>date.split("-").reverse().join("/");
export function BackdatedExpenses({admin=false,scope=""}:{admin?:boolean;scope?:string}){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[lastDate,setLastDate]=useState("");
  const id=useRef("");
  const load=useCallback(async(signal?:AbortSignal)=>{
    try {
      const res=await fetch(url+"?page="+page+(admin?"&vue=admin":""),{cache:"no-store",signal});
      const next=await readApiJson<Data>(res,"Impossible de charger les dépenses.");
      if(!signal?.aborted)setData(next);
    }catch(e){if(!signal?.aborted){setError(e instanceof Error?e.message:"Dépenses indisponibles.");setData(empty);}}
  },[admin,page]);
  useEffect(()=>{const c=new AbortController();void Promise.resolve().then(()=>load(c.signal));return()=>c.abort();},[load]);
  useEffect(()=>{
    if(admin)return;
    const refresh=()=>{setError("");void load();};
    window.addEventListener("barafor-expense-drafts",refresh);
    return()=>window.removeEventListener("barafor-expense-drafts",refresh);
  },[admin,load]);
  async function mutate(method:string,body:object){
    setBusy(true);setError("");setNotice("");
    try{
      const res=await fetch(url,{method,headers:{"Content-Type":"application/json",...(method==="POST"?{"x-barafor-shop":shopIdFromScope(scope)}:{})},body:JSON.stringify(body)});
      await readApiJson(res,"Impossible d’enregistrer cette opération.");
      if(method==="POST"){setAdding(false);setNotice("Demande envoyée. Elle ne sera comptabilisée qu’après validation.");}
      else setNotice("Décision enregistrée.");
      if(page===0)await load();else setPage(0);
    }catch(e){setError(e instanceof Error?e.message:"Opération indisponible.");}
    finally{setBusy(false);}
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const row=new FormData(e.currentTarget);
    void mutate("POST",{id:id.current,label:row.get("label"),amount:Number(row.get("amount")),category:row.get("category"),reason:row.get("reason"),occurredOn:row.get("date")});
  }
  return <section className={admin?undefined:"panel table-panel"}>
    <h2>Dépenses saisies après coup</h2>
    <p>{admin?"Seul un administrateur plateforme différent de l’auteur et du propriétaire peut approuver, avec un motif.":"Une dépense passée est d’abord soumise à l’administrateur Barrafort. Elle ne change jamais la caisse du jour."}</p>
    {!admin&&!adding&&<button className="outline-button" type="button" onClick={()=>{id.current=crypto.randomUUID();setLastDate(shopDay(new Date(Date.now()-86400000),Intl.DateTimeFormat().resolvedOptions().timeZone||undefined));setAdding(true);}}>Saisir une dépense passée</button>}
    {adding&&<form onSubmit={submit}>
      <label>Date de la dépense<input type="date" name="date" min="2000-01-01" max={lastDate} required/></label>
      <label>Libellé de la dépense<input name="label" maxLength={160} required/></label>
      <label>Montant<input name="amount" type="number" min="1" max="1000000000" step="1" required/></label>
      <label>Catégorie<select name="category" required>{EXPENSE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Pourquoi la saisie est-elle tardive ?<input name="reason" minLength={8} maxLength={220} required/></label>
      <button type="submit" className="solid-button" disabled={busy}>Soumettre pour validation</button>{" "}
      <button type="button" className="outline-button" disabled={busy} onClick={()=>setAdding(false)}>Annuler</button>
    </form>}
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!data&&!error&&<p>Chargement…</p>}
    {data?.rows.length===0&&<p>Aucune dépense passée enregistrée.</p>}
    <div className="backdated-list">
      {data?.rows.map(row=><article className="backdated-entry" key={row.id}>
        <strong>{row.label} · {money(row.amount,row.currency)}</strong>
        <p>Saisie après coup · {statusLabel[row.status]}</p>
        {row.shop_name&&<p>Boutique : {row.shop_name}</p>}
        <p>Dépense du {frenchDay(row.occurred_on)} · Enregistrée le {formatEventDate(row.recorded_at)} · {row.category}</p>
        <p>Motif : {row.reason}</p>
        {row.reviewed_at&&<p>Décision le {formatEventDate(row.reviewed_at)} : {row.review_note}</p>}
        {!admin&&row.status==="draft"&&<form onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          void mutate("POST",{id:row.id,submitDraft:true,reason:f.get("draftReason")});
        }}><label>Motif de saisie tardive pour {row.label}<input name="draftReason" minLength={8} maxLength={220} required/></label>
          <button className="solid-button" type="submit" disabled={busy}>Soumettre ce brouillon</button></form>}
        {admin&&row.status==="pending"&&<form className="platform-review" onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          void mutate("PATCH",{id:row.id,decision:f.get("decision"),note:f.get("note")});
        }}><label>Motif de décision pour {row.label}<input name="note" maxLength={220} minLength={8} required/></label>
          <label>Décision<select name="decision" required defaultValue=""><option value="" disabled>Choisir une décision</option><option value="approved">Approuver</option><option value="rejected">Refuser</option></select></label>
          <button className="solid-button" type="submit" disabled={busy}>Valider la décision</button>
        </form>}
      </article>)}
    </div>
    <div className="ops">{page>0&&<button type="button" onClick={()=>{setData(null);setError("");setPage(n=>n-1);}}>Page précédente</button>}
      {(data?.rows.length??0)===50&&<button type="button" onClick={()=>{setData(null);setError("");setPage(n=>n+1);}}>Page suivante</button>}</div>
    {!admin&&data?.totals&&data.totals.length>0&&<details><summary>Totaux approuvés par date d’origine (60 derniers jours avec saisies tardives)</summary>
      <ul>{data.totals.map(t=><li key={t.occurred_on+t.currency}>{frenchDay(t.occurred_on)} : {money(t.amount,t.currency)}</li>)}</ul>
    </details>}
  </section>;
}
