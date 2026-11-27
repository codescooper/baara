"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {readApiJson} from "../lib/http";
type Client={id:string;name:string;contact:string;status:string;purchases:number;repairs:number};
const route="/api/shop-customers";
export default function Registry(){
  const [clients,setClients]=useState<Client[]>([]),[active,setActive]=useState<Client|null>(null),[reason,setReason]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState(""),[reload,refresh]=useState(0);
  const [activation,setActivation]=useState<{client:string;code:string}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(route+"?q="+encodeURIComponent(filter),{cache:"no-store",signal:controller.signal})
     .then(r=>readApiJson<{customers:Client[]}>(r,"Registre indisponible."))
     .then(d=>setClients(d.customers)).catch(e=>{if(!controller.signal.aborted)setReason(e.message);});
    return ()=>controller.abort();
  },[filter,reload]);
  function submit(ev:FormEvent<HTMLFormElement>,action:string,customer?:string){
    ev.preventDefault();const form=ev.currentTarget,values=Object.fromEntries(new FormData(form));
    setBusy(true);setReason("");setNotice("");setActivation(null);
    void fetch(route,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...values,action,customer,attested:values.attested==="on"})})
      .then(r=>readApiJson<{client?:string;code?:string}>(r,"Action non confirmée."))
      .then(d=>{form.reset();setActive(null);if(d.client&&d.code)setActivation({client:d.client,code:d.code});setNotice("Registre mis à jour.");refresh(n=>n+1);})
      .catch(e=>setReason(e.message)).finally(()=>setBusy(false));
  }
  return <>
    {reason&&<p role="alert">{reason}</p>}{notice&&<p role="status">{notice}</p>}
    {activation&&<section><h2>Activation du compte client</h2><p>Identifiant client : <code>{activation.client}</code></p><p>Code d’activation : <code>{activation.code}</code></p><p>Remettez ces deux valeurs en privé, valables 24 heures pour l’activation, puis indiquez le lien <Link href="/mon-compte-client">Mon compte client</Link>. Ne publiez pas le code.</p><button type="button" onClick={()=>setActivation(null)}>Effacer l’affichage du code</button></section>}
    <section><h2>Créer une fiche</h2><form className="ops" onSubmit={e=>submit(e,"create")}><label>Nom<input name="name" minLength={2} maxLength={120} required/></label><label>E-mail ou téléphone international<input name="contact" maxLength={160} required/></label><button disabled={busy}>Créer la fiche client</button></form></section>
    <section><h2>Fiches clients</h2><form className="ops" onSubmit={e=>{e.preventDefault();setActive(null);setFilter(query.trim());}}><label>Rechercher<input value={query} onChange={e=>setQuery(e.target.value)} maxLength={100}/></label><button>Rechercher</button></form>
    {!clients.length&&<p>Aucune fiche trouvée.</p>}
    {clients.map(c=><article className="record" key={c.id}><strong>{c.name}</strong><p>{c.contact} · {c.status==="verified"?"Vérifié en personne":"À vérifier"} · {c.purchases} achat(s), {c.repairs} dépôt(s)</p><button type="button" onClick={()=>setActive(c)}>Ouvrir la fiche de {c.name}</button></article>)}
    </section>
    {active&&<section><h2>{active.name}</h2>
    {active.status!=="verified"?<form className="ops" onSubmit={e=>submit(e,"verify",active.id)}><label><input type="checkbox" name="attested" required/> J’ai vérifié en personne que cette fiche correspond au client et à son contact.</label><button disabled={busy}>Marquer le client vérifié</button></form>:
    <><form className="ops" onSubmit={e=>submit(e,"activation",active.id)}><label><input type="checkbox" name="attested" required/> Je remets le code au client vérifié en privé.</label><button disabled={busy}>Émettre un code d’activation</button></form>
    <form className="ops" onSubmit={e=>submit(e,"claim",active.id)}><label>Code privé du reçu<input name="proof" minLength={32} maxLength={32} required autoComplete="off"/></label><button disabled={busy}>Rattacher l’achat</button></form><p>Le QR public ne permet pas de rattacher l’achat. Seul le code remis lors de la vente fonctionne, pendant 90 jours.</p>
    <form className="ops" onSubmit={e=>submit(e,"repair",active.id)}><label>Référence du bon de dépôt<input name="record" minLength={36} maxLength={36} required/></label><label><input type="checkbox" name="attested" required/> J’ai vérifié le bon de dépôt et l’identité en personne.</label><button disabled={busy}>Rattacher le dépôt</button></form></>}
    </section>}
  </>;
}
