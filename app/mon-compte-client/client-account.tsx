"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {readApiJson} from "../lib/http";
type Account={name:string;purchases:{token:string;id:string;total:number;currency:string;date:string}[]};
const endpoint="/api/customer-account";
async function account(){
  const res=await fetch(endpoint,{cache:"no-store"});
  if(res.status===401)return null;
  return readApiJson<Account>(res,"Espace client indisponible.");
}
export default function ClientAccount(){
  const [profile,setProfile]=useState<Account|null>(null),[loaded,setLoaded]=useState(false),[activate,setActivate]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
  useEffect(()=>{let active=true;account().then(p=>{if(active)setProfile(p);}).catch(()=>{if(active)setError("Espace client indisponible.");}).finally(()=>{if(active)setLoaded(true);});return()=>{active=false;};},[]);
  async function command(action:string, fields:Record<string,FormDataEntryValue>={}){
    setBusy(true);setError("");setStatus("");
    try{
      if(action==="activate"&&fields.password!==fields.repeat)throw new Error("Les mots de passe ne correspondent pas.");
      const {repeat,...input}=fields;
      void repeat;
      const res=await fetch(endpoint,{method:"POST",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({...input,action})});
      await readApiJson(res,"Action non confirmée.");
      setProfile(await account());
      if(action==="claim")setStatus("Votre achat a été rattaché.");
      return true;
    }catch(e){setError(e instanceof Error?e.message:"Action non confirmée.");return false;}
    finally{setBusy(false);}
  }
  function submit(e:FormEvent<HTMLFormElement>,action:string){
    e.preventDefault();
    const form=e.currentTarget;
    void command(action,Object.fromEntries(new FormData(form))).then(ok=>{if(ok)form.reset();});
  }
  return <>
  {error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}
  {!loaded?<p>Chargement…</p>:!profile?<section><h2>{activate?"Activer votre compte":"Connexion client"}</h2>
    <p>Utilisez l’identifiant remis par votre boutique. Pour une première connexion, demandez-lui votre code privé d’activation.</p>
    <button type="button" onClick={()=>{setActivate(x=>!x);setError("");}}>{activate?"J’ai déjà activé mon compte":"Première connexion"}</button>
    <form className="ops" method="post" onSubmit={e=>submit(e,activate?"activate":"login")}>
      <label>Identifiant client<input required name="client" minLength={36} maxLength={36} autoComplete="username" spellCheck={false}/></label>
      {activate&&<label>Code d’activation<input required name="code" minLength={32} maxLength={32} autoComplete="off" spellCheck={false}/></label>}
      <label>Mot de passe<input required name="password" type="password" minLength={activate?12:1} maxLength={128} autoComplete={activate?"new-password":"current-password"}/></label>
      {activate&&<label>Confirmer le mot de passe<input required name="repeat" type="password" minLength={12} maxLength={128} autoComplete="new-password"/></label>}
      <button type="submit" disabled={busy}>{activate?"Activer le compte":"Se connecter au compte client"}</button>
    </form>
  </section>:<>
    <section><h2>Bonjour {profile.name}</h2><button type="button" disabled={busy} onClick={()=>void command("logout")}>Se déconnecter du compte client</button></section>
    <section><h2>Rattacher un achat</h2><p>Saisissez le code privé reçu du vendeur. Le QR public seul ne suffit pas.</p>
      <form className="ops" method="post" onSubmit={e=>submit(e,"claim")}><label>Code privé du reçu<input name="proof" required minLength={32} maxLength={32} autoComplete="off" spellCheck={false}/></label><button disabled={busy}>Rattacher mon achat</button></form>
    </section>
    <section><h2>Mes achats</h2>{profile.purchases.length===0?<p>Aucun achat rattaché.</p>:profile.purchases.map(p=><article className="record" key={p.token}>
      <Link href={"/recu/"+encodeURIComponent(p.token)}>Reçu {p.id}</Link> · {p.total} {p.currency} · <time>{p.date.slice(0,10)}</time>
    </article>)}</section>
  </>}
  </>;
}
