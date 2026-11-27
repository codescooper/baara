"use client";
import {useEffect,useId,useState,type FormEvent} from "react";
import {compareInspection,emptyInspection,groups,outcomes,phases,tests,type Inspection,type InspectionView,type Outcome,type Phase} from "../lib/workshop-inspections";
import styles from "./device-inspections.module.css";

type Data={reference:string|null;forms:InspectionView[];history:InspectionView[];previousCycles:InspectionView[];finalCycle:number};
const fmt=(t:string)=>new Date(t).toLocaleString("fr-FR",{timeZone:"Africa/Abidjan"});
async function request(id:string,body?:object):Promise<Data>{
  const res=await fetch("/api/workshop-inspections?id="+encodeURIComponent(id),{cache:"no-store",
    ...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,id})}:{})});
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||"Fiche indisponible.");
  return data;
}
export default function DeviceInspections({id,closed}:{id:string;closed:boolean}){
  const [opened,setOpened]=useState(false);
  return <details className={styles.panel} onToggle={e=>setOpened(e.currentTarget.open)}>
    <summary>Contrôles du téléphone</summary>
    {opened&&<Checks id={id} closed={closed}/>}
  </details>;
}
function draftState(forms:InspectionView[]):Record<Phase,Inspection>{
  return {reception:forms.find(x=>x.phase==="reception")||emptyInspection(),restitution:forms.find(x=>x.phase==="restitution")||emptyInspection()};
}
function Checks({id,closed}:{id:string;closed:boolean}){
  const fieldPrefix=useId();
  const [data,setData]=useState<Data|null>(null),[phase,setPhase]=useState<Phase>("reception");
  const [drafts,setDrafts]=useState(()=>draftState([])),[reference,setReference]=useState("");
  const [notice,setNotice]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    request(id).then(d=>{if(live){setData(d);setDrafts(draftState(d.forms));}}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[id]);
  const draft=drafts[phase], stored=data?.forms.find(f=>f.phase===phase);
  const edit=(apply:(r:Inspection)=>Inspection)=>setDrafts(old=>({...old,[phase]:apply(old[phase])}));
  const sealed=Boolean(stored?.validatedAt), locked=sealed||closed;
  async function run(body:object,message:string){
    if(busy)return;setError("");setNotice("");setBusy(true);
    try{
      const d=await request(id,body), result=d.forms.find(f=>f.phase===phase);
      setData(d);
      if(result)setDrafts(old=>({...old,[phase]:result}));
      setNotice(message);
    }catch(e){setError(e instanceof Error?e.message:"Fiche indisponible.");}
    finally{setBusy(false);}
  }
  function link(e:FormEvent<HTMLFormElement>, reuse:boolean){
    e.preventDefault();
    if(reuse&&!window.confirm("Confirmer que cette référence correspond au téléphone physique présenté ? Le lien sera conservé avec les contrôles."))return;
    void run({action:"link",reference:reuse?reference:""},"Référence appareil enregistrée.");
  }
  function validate(){
    if(!window.confirm("Valider et figer les constats de cette fiche ? La date et l’auteur seront enregistrés."))return;
    void run({action:"validate",phase,cycle:phase==="reception"?0:data?.finalCycle,revision:stored?.revision??0,form:draft},"Fiche validée.");
  }
  const mostRecent=data?.history[0];
  const intake=data?.forms.find(x=>x.phase==="reception"&&x.validatedAt);
  const finish=data?.forms.find(x=>x.phase==="restitution"&&x.validatedAt);
  const blocked=(key:string)=>draft.safetyHold&&tests.some(x=>x.key===key&&x.powered);
  return <>
    <p>Ne saisissez aucun IMEI, numéro de série, PIN, mot de passe, nom de client ni contenu de l’appareil dans cette fiche. Ne consultez aucun contenu privé.</p>
    {notice&&<p className="bej-status" role="status">{notice}</p>}{error&&<p className="bej-alert" role="alert">{error}</p>}
    {!data&&!error&&<p>Chargement des contrôles.</p>}
    {data&&!data.reference&&!closed&&<>
      <p>Un téléphone est reconnu uniquement sur sa référence atelier, après votre vérification. La marque ou le modèle ne suffisent pas.</p>
      <button className="bej-secondary" type="button" disabled={busy} onClick={()=>void run({action:"link",reference:""},"Référence appareil enregistrée.")}>Attribuer une référence appareil</button>
      <form onSubmit={e=>link(e,true)}>
        <label>Référence APP d’un appareil déjà passé<input value={reference} maxLength={40} onChange={e=>setReference(e.currentTarget.value)} required placeholder="APP-…"/></label>
        <button disabled={busy}>Reconnaître cet appareil</button>
      </form>
    </>}
    {data&&!data.reference&&closed&&<p>Ancien dossier clos : aucun contrôle enregistré.</p>}
    {data?.reference&&<>
      <label>Référence atelier réutilisable<input readOnly value={data.reference} onFocus={e=>e.currentTarget.select()}/></label>
      <nav className={styles.tabs} aria-label="Phase du contrôle">{Object.entries(phases).map(([key,label])=><button className="bej-secondary" type="button" key={key} onClick={()=>setPhase(key as Phase)} aria-pressed={phase===key} disabled={busy}>{label}</button>)}</nav>
      <h4>{phases[phase]}</h4>
      {sealed?<p>Validée le {fmt(stored!.validatedAt!)} par {stored!.validator} · fiche verrouillée.</p>:stored?<p>Brouillon enregistré le {fmt(stored.updatedAt)}.</p>:<p>Pas de fiche enregistrée pour cette phase.</p>}
      <fieldset disabled={locked||busy} className={styles.checks}>
        <legend>Vérifications pas à pas</legend>
        <label className={styles.toggle}><input type="checkbox" checked={draft.safetyHold} onChange={e=>{
          const enabled=e.currentTarget.checked;
          edit(old=>({...old,safetyHold:enabled}));
        }}/> Ne pas alimenter ni brancher l’appareil : risque physique</label>
        {draft.safetyHold&&<>
          <p>Ne branchez pas l’appareil, n’essayez pas de le démarrer. Validez les constats visuels et notez les tests impossibles.</p>
          <label>Motif de sécurité<input value={draft.safetyReason} maxLength={180} onChange={e=>{const value=e.currentTarget.value;edit(old=>({...old,safetyReason:value}));}}/></label>
          {!locked&&<button className="bej-secondary" type="button" disabled={!draft.safetyReason.trim()} onClick={()=>edit(old=>({...old,findings:{...old.findings,...Object.fromEntries(tests.filter(t=>t.powered&&old.findings[t.key]?.outcome!=="na").map(t=>[t.key,{outcome:"blocked",note:old.safetyReason}]))}}))}>Noter les tests sous tension comme non testables</button>}
        </>}
        {groups.map(group=><fieldset className={styles.group} key={group.label}><legend>{group.label}</legend>
          {group.items.map(([key,label])=>{
            const item=draft.findings[key];
            return <div className={styles.item} key={key}>
              <div><label htmlFor={fieldPrefix+key}>{label}</label><select id={fieldPrefix+key} aria-label={label} value={item?.outcome??""} onChange={e=>{
                const value=e.currentTarget.value as Outcome|"";
                edit(old=>{const findings={...old.findings};if(value)findings[key]={outcome:value,note:findings[key]?.note??""};else delete findings[key];return {...old,findings};});
              }}><option value="">À renseigner</option>{Object.entries(outcomes).map(([v,l])=><option key={v} value={v} disabled={blocked(key)&&(v==="ok"||v==="defect")}>{l}</option>)}</select></div>
              {item&&<label>Constat : {label}<input maxLength={170} value={item.note} placeholder={item.outcome==="blocked"||item.outcome==="defect"?"Motif obligatoire":"Facultatif"} onChange={e=>{const value=e.currentTarget.value;edit(old=>({...old,findings:{...old.findings,[key]:{...old.findings[key],note:value}}}));}}/></label>}
            </div>;
          })}
        </fieldset>)}
        {phase==="restitution"&&<label>Interventions et pièces déclarées<textarea value={draft.declaredWork} maxLength={300} placeholder="Indiquez l’intervention ou « Aucune intervention »" onChange={e=>{const value=e.currentTarget.value;edit(old=>({...old,declaredWork:value}));}}/></label>}
      </fieldset>
      {!locked&&<div className={styles.tabs}><button type="button" className="bej-secondary" disabled={busy} onClick={()=>void run({action:"save",phase,cycle:phase==="reception"?0:data?.finalCycle,revision:stored?.revision??0,form:draft},"Brouillon enregistré.")}>Enregistrer le brouillon</button>
        <button type="button" disabled={busy||(phase==="restitution"&&!intake)} onClick={validate}>Valider la fiche de {phase}</button></div>}
      {intake&&finish&&<Comparison title="Écarts observés entre réception et restitution" before={intake} after={finish}/>}
      {data.previousCycles.length>0&&<details><summary>Contrôles validés avant une reprise d’intervention</summary>
        {data.previousCycles.map(old=><section key={old.validatedAt}><p>{fmt(old.validatedAt!)} · {old.validator}</p><p>Interventions déclarées : {old.declaredWork}</p>
          <ul>{tests.map(t=><li key={t.key}>{t.label} : {outcomes[old.findings[t.key].outcome]}{old.findings[t.key].note&&" · "+old.findings[t.key].note}</li>)}</ul></section>)}
      </details>}
      {mostRecent&&<>
        <h4>Dernier contrôle validé d’un passage précédent</h4>
        <p>{phases[mostRecent.phase]} · {fmt(mostRecent.validatedAt!)}. Aucun détail client.</p>
        {intake?<Comparison title="Écarts entre le dernier contrôle précédent et cette réception" before={mostRecent} after={intake} compareNotes={false}/>:<p>Validez la réception pour comparer les constats.</p>}
      </>}
      <p>Un écart de test est un constat à vérifier, pas une preuve de modification matérielle. Les interventions et pièces sont déclarées manuellement.</p>
    </>}
  </>;
}
function Comparison({title,before,after,compareNotes=true}:{title:string;before:Inspection;after:Inspection;compareNotes?:boolean}){
  const rows=compareInspection(before,after).filter(x=>compareNotes||x.before.outcome!==x.after.outcome);
  return <section className={styles.compare}><h4>{title}</h4>
    {rows.length?<ul>{rows.map(r=><li key={r.key}>{r.label} : {outcomes[r.before.outcome]} → {outcomes[r.after.outcome]}{r.comparable?"":" · résultat non comparable"}{compareNotes&&r.before.note&&" · Avant : "+r.before.note}{compareNotes&&r.after.note&&" · Après : "+r.after.note}</li>)}</ul>:<p>Aucun écart relevé. Un test impossible ne prouve pas que l’appareil est inchangé.</p>}
    {before.safetyHold!==after.safetyHold&&<p>Le statut « ne pas alimenter » a changé. Vérifiez la cause avant tout essai.</p>}
  </section>;
}
