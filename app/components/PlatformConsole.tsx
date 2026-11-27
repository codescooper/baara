"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import {PilotDashboard} from "./PilotDashboard";

import {BackdatedExpenses} from "./BackdatedExpenses";

type Section="activite"|"boutiques"|"comptes"|"invitations"|"retours"|"depenses";
const tabs:Record<Section,string>={activite:"Activité",boutiques:"Boutiques",comptes:"Comptes",invitations:"Invitations",retours:"Retours pilotes",depenses:"Dépenses passées"};
type Entry={id:string;name:string;email:string;activity?:string;updated?:string;created?:string;suspended?:number;admin?:boolean};
type Invite={id:string;email:string;status:string;expires_at:string};
type Support={id:string;before_name:string;after_name:string;reason:string;status:string;expires_at?:string};
type Payload={rows?:Entry[];invites?:Invite[];shops?:{n:number};accounts?:{n:number};events?:{n:number;active:number};types?:{type:string;n:number}[];audit?:{date:string;action:string;actor:string|null;target:string|null;reason:string|null}[];code?:string;email?:string};
const date=(x?:string)=>x ? new Date(x.includes("T")?x:x.replace(" ","T")+"Z").toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"}) : "—";
const states:Record<string,string>={pending:"En attente",approved:"Autorisé",declined:"Refusé ou révoqué",applied:"Appliqué",expired:"Expiré",unused:"Disponible",used:"Utilisé",revoked:"Révoqué"};
const eventLabels:Record<string,string>={sale:"Ventes",expense:"Dépenses",credit:"Crédits",payment:"Paiements",cancellation:"Annulations",closure:"Clôtures",qr_print:"Impressions QR",restore:"Restaurations",expense_delete:"Suppressions de dépenses",expense_update:"Modifications de dépenses"};
async function api<T>(path:string,method="GET",body?:object,signal?:AbortSignal):Promise<T>{
  const r=await fetch(path,{method,cache:"no-store",signal,...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||"Opération impossible.");
  return data as T;
}
const message=(e:unknown)=>e instanceof Error?e.message:"Opération impossible.";
export function PlatformConsole(){
  const [tab,setTab]=useState<Section>("activite"),[keyword,setKeyword]=useState(""),[query,setQuery]=useState(""),[page,setPage]=useState(0);
  const [refresh,setRefresh]=useState(0),[data,setData]=useState<Payload|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false),[chosen,setChosen]=useState<Entry|null>(null),[code,setCode]=useState<{email:string;code:string}|null>(null);
  const reload=()=>setRefresh(n=>n+1);
  useEffect(()=>{
    if(tab==="retours"||tab==="depenses")return;
    const controller=new AbortController();
    const url=tab==="invitations"?"/api/beta-invites":"/api/administration?"+new URLSearchParams({section:tab,q:query,page:String(page)});
    api<Payload>(url,"GET",undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(e=>{if(!controller.signal.aborted)setError(message(e));});
    return()=>controller.abort();
  },[tab,query,page,refresh]);
  function reset(){setData(null);setError("");setNotice("");setCode(null);setChosen(null);}
  function select(next:Section){if(tab===next)return;reset();setTab(next);setKeyword("");setQuery("");setPage(0);}
  async function change(path:string,method:string,body:object,label:string){
    setBusy(true);setError("");setNotice("");setCode(null);
    try{
      const out=await api<Payload>(path,method,body);
      if(out.code&&out.email)setCode({code:out.code,email:out.email});
      setNotice(label);reload();
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const filter=(ev:FormEvent)=>{ev.preventDefault();setError("");setData(null);setChosen(null);setPage(0);setQuery(keyword.trim());reload();};
  const rows=data?.rows||[];
  const sensitiveResult=code&&<div className="platform-result" role="status">
    <h3>{tab==="invitations"?"Code d’invitation":"Code de récupération"}</h3>
    <p><strong>{code.email}</strong><br/><code>{code.code}</code></p>
    <p>Copie le code maintenant. Il n&apos;apparaîtra plus dans la liste.</p>
    <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(code.code);setNotice("Code copié.");}catch{setNotice("Sélectionne et copie le code à l'écran.");}}}>Copier le code</button>
  </div>;
  return <>
    <nav aria-label="Administration">{(Object.keys(tabs) as Section[]).map(x=><button key={x} type="button" disabled={busy} aria-pressed={tab===x} onClick={()=>select(x)}>{tabs[x]}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {tab==="depenses"&&<BackdatedExpenses admin/>}
    {tab==="retours"&&<PilotDashboard feedbackOnly/>}
    {!data&&tab!=="retours"&&tab!=="depenses"&&!error&&<p role="status">Chargement…</p>}
    {tab==="activite"&&data&&<><section><h2>Indicateurs</h2><div className="metrics">
      <article><strong>{data.shops?.n}</strong>Boutiques configurées, au total</article><article><strong>{data.accounts?.n}</strong>Comptes, au total</article><article><strong>{data.events?.active}</strong>Boutiques actives, 7 jours</article><article><strong>{data.events?.n}</strong>Opérations, 7 jours</article>
    </div><h3>Opérations par type sur 7 jours</h3>{data.types?.length?<ul>{data.types.map(t=><li key={t.type}>{eventLabels[t.type]||t.type} : {t.n}</li>)}</ul>:<p>Aucune opération.</p>}</section>
    <section><h2>Journal des interventions</h2><p>40 dernières actions d’administration.</p>{data.audit?.length?<ul>{data.audit.map((a,i)=><li key={i}>{date(a.date)} · {a.action} · {a.actor||"Compte inconnu"} → {a.target||"Invitation"}{a.reason&&" · "+a.reason}</li>)}</ul>:<p>Aucune intervention enregistrée.</p>}</section></>}
    {(tab==="boutiques"||tab==="comptes")&&<section><h2>{tabs[tab]}</h2><form className="platform-field-action" onSubmit={filter}><label>Rechercher par nom ou e-mail <input value={keyword} onChange={e=>setKeyword(e.target.value)} maxLength={100}/></label><button disabled={busy} type="submit">Rechercher</button></form>
      {tab==="comptes"&&sensitiveResult}
      {data&&!rows.length&&<p>Aucun résultat.</p>}
      {rows.map(x=><article className="record" key={x.id}><strong>{x.name}</strong><div>{x.email}</div>
        {tab==="boutiques"?<><div>{x.activity} · Mise à jour : {date(x.updated)}</div><button type="button" onClick={()=>setChosen(x)}>Proposer une correction</button></>:
        <><div>{x.admin?"Administrateur plateforme":x.suspended?"Compte suspendu":"Compte actif"} · Créé : {date(x.created)}</div>
        {!x.admin&&<button type="button" onClick={()=>setChosen(x)}>{x.suspended?"Réactiver le compte":"Suspendre le compte"}</button>}
        {!x.suspended&&!x.admin&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Créer un code à remettre seulement après vérification de l’identité ?"))void change("/api/password-resets","POST",{email:x.email},"Code de récupération créé, valable 30 minutes.");}}>Créer un code de récupération</button>}</>}
      </article>)}
      <div className="ops"><button disabled={!page||busy} onClick={()=>{setData(null);setChosen(null);setPage(n=>n-1);}}>Précédent</button><span>Page {page+1}</span><button disabled={rows.length<40||busy} onClick={()=>{setData(null);setChosen(null);setPage(n=>n+1);}}>Suivant</button></div>
      {chosen&&<form key={chosen.id} className="record platform-review" onSubmit={e=>{
        e.preventDefault();
        const f=new FormData(e.currentTarget),reason=String(f.get("reason")||"");
        if(tab==="boutiques")void change("/api/administration/support","POST",{action:"request",owner:chosen.id,name:f.get("name"),reason},"Proposition enregistrée. Le commerçant peut l’autoriser dans Assistance boutique.");
        else if(window.confirm(chosen.suspended?"Confirmer la réactivation ?":"Confirmer la suspension et la déconnexion de ce compte ?"))void change("/api/administration","PATCH",{action:chosen.suspended?"restore":"suspend",id:chosen.id,reason},"État du compte mis à jour.");
        setChosen(null);
      }}><h3>{chosen.name}</h3>{tab==="boutiques"&&<label>Nouveau nom<input name="name" defaultValue={chosen.name} required minLength={2} maxLength={100}/></label>}
      <label>Motif<input name="reason" required minLength={8} maxLength={220}/></label><div className="ops"><button disabled={busy}>Confirmer</button><button type="button" onClick={()=>setChosen(null)}>Annuler</button></div></form>}
    </section>}
    {tab==="boutiques"&&<SupportCases key={refresh}/>}
    {tab==="invitations"&&<section><h2>Invitations</h2><p>Les codes sont nominatifs, à usage unique et valables 14 jours.</p>
      <form className="platform-field-action" onSubmit={e=>{e.preventDefault();void change("/api/beta-invites","POST",{email:new FormData(e.currentTarget).get("email")},"Invitation créée. Aucun message envoyé.");}}><label>E-mail du testeur<input name="email" type="email" autoComplete="email" maxLength={160} required/></label><button disabled={busy} type="submit">Créer l’invitation</button></form>
      {sensitiveResult}
      <h3>100 dernières invitations</h3>{data?.invites?.length===0&&<p>Aucune invitation.</p>}
      {data?.invites?.map(x=><article className="record platform-list-entry" key={x.id}><strong>{x.email}</strong><p className="platform-meta">{states[x.status]||x.status} · Expiration : {date(x.expires_at)}</p>
        {x.status==="unused"&&<div className="ops"><button type="button" disabled={busy} onClick={()=>{if(window.confirm("Révoquer cette invitation inutilisée ?"))void change("/api/beta-invites","DELETE",{id:x.id},"Invitation révoquée.");}}>Révoquer</button></div>}
      </article>)}</section>}

  </>;
}

export function SupportCases({owner=false}:{owner?:boolean}){
  const [rows,setRows]=useState<Support[]|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const url="/api/administration/support"+(owner?"?mode=owner":"");
  const load=useCallback(async(signal?:AbortSignal)=>{try{setRows((await api<{rows:Support[]}>(url,"GET",undefined,signal)).rows);}catch(e){if(!signal?.aborted)setError(message(e));}},[url]);
  useEffect(()=>{const controller=new AbortController();void Promise.resolve().then(()=>load(controller.signal));return()=>controller.abort();},[load]);
  async function act(id:string,action:string){
    setBusy(true);setError("");setNotice("");
    try{await api(url,"POST",{id,action});setNotice(action==="apply"?"Correction appliquée et journalisée.":action==="approve"?"Accord donné pour 30 minutes.":"Demande refusée ou accord retiré.");await load();}
    catch(e){setError(message(e));await load();}finally{setBusy(false);}
  }
  return <section><h2>Demandes de correction</h2>
    <p>{owner?"Tu peux autoriser uniquement le nouveau nom affiché ci-dessous.": "Pour l’instant, le support peut corriger le nom d’une boutique, pas ses ventes ni son stock."}</p>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    <button type="button" disabled={busy} onClick={()=>{setError("");void load();}}>Actualiser les demandes</button>
    {!rows&&!error&&<p>Chargement…</p>}{rows?.length===0&&<p>Aucune demande.</p>}
    {rows?.map(r=><article className="record" key={r.id}><strong>{r.before_name} → {r.after_name}</strong><p>{r.reason}</p><p>{states[r.status]||r.status}{r.status==="approved"&&" jusqu’au "+date(r.expires_at)}</p>
      <div className="ops">{owner&&r.status==="pending"&&<button disabled={busy} onClick={()=>void act(r.id,"approve")}>Autoriser 30 minutes</button>}
      {owner&&(r.status==="pending"||r.status==="approved")&&<button disabled={busy} onClick={()=>void act(r.id,"decline")}>{r.status==="pending"?"Refuser":"Retirer mon accord"}</button>}
      {!owner&&r.status==="approved"&&<button disabled={busy} onClick={()=>{if(window.confirm("Appliquer uniquement ce changement de nom ?"))void act(r.id,"apply");}}>Appliquer la correction</button>}</div></article>)}
  </section>;
}
