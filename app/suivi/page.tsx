"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import "../bej.css";
export default function Suivi(){
  const [result,setResult]=useState<{status:string;updated:string}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[token,setToken]=useState("");
  function check(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!busy)void lookup(token.trim().toLowerCase());}
  async function lookup(token:string){
    setBusy(true);setResult(null);setError("");
    try{
      const response=await fetch("/api/bej-reparations",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"suivi",token})});
      const data=await response.json();
      if(!response.ok){setError(data.error);return;} setResult(data);
    }catch{setError("Impossible de vérifier le dossier. Réessaie quand la connexion est rétablie.");}finally{setBusy(false);}
  }
  // The QR of the deposit slip opens /suivi#<code>: the fragment stays in the browser.
  useEffect(()=>{const fromQr=window.location.hash.slice(1).trim().toLowerCase();if(/^[0-9a-f]{32}$/.test(fromQr))void Promise.resolve().then(()=>{setToken(fromQr);return lookup(fromQr);});},[]);
  return <main className="bej"><header className="bej-nav"><Link className="bej-logo" href="/"><span>B</span> BARAFOR</Link><Link href="/">Retour au site</Link></header>
    <p className="bej-kicker" style={{marginTop:25}}>SUIVI CLIENT</p><h1>Où en est mon appareil ?</h1>
    <form className="bej-form" onSubmit={check}><label>Code de suivi du bon de dépôt<input name="token" value={token} onChange={e=>setToken(e.target.value)} required minLength={32} maxLength={32} autoCapitalize="none" spellCheck={false} autoComplete="off"/></label><button type="submit" disabled={busy}>{busy?"Vérification…":"Voir l’avancement"}</button></form>
    {error&&<p role="alert" className="bej-alert">{error}</p>}
    {result&&<section className="bej-result" aria-live="polite"><h2>{result.status}</h2><p>Mis à jour le {new Date(result.updated).toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"})}.</p></section>}
  </main>
}
