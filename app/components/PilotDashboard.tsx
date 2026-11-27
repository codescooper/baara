"use client";

import { useEffect, useRef, useState } from "react";
import type { PilotFeedback } from "../types";
import { readApiJson } from "../lib/http";

export function PilotDashboard({feedbackOnly=false}:{feedbackOnly?:boolean}={}) {
  const [data, setData] = useState<{
    feedback: PilotFeedback[];
    shops: number;
    events: number;
    activeUsers: number;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadError,setLoadError]=useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteState, setInviteState] = useState<"idle" | "sending" | "error">("idle");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetState, setResetState] = useState<"idle" | "sending" | "error">("idle");

  useEffect(() => {
    const controller=new AbortController();
    fetch("/api/feedback",{cache:"no-store",signal:controller.signal})
      .then((r) => readApiJson<{ feedback: PilotFeedback[]; shops: number; events: number; activeUsers: number }>(r, "Impossible de charger les retours pilotes."))
      .then(result=>{if(!controller.signal.aborted){setData(result);setLoadError("");}})
      .catch((e:unknown)=>{if(!controller.signal.aborted)setLoadError(e instanceof Error ? e.message : "Impossible de charger les retours pilotes.");});
    return ()=>controller.abort();
  }, [refresh]);

  const update = async (id: number, status: PilotFeedback["status"], response: string) => {
    const request=await fetch("/api/feedback",{
      method:"PATCH",headers:{"content-type":"application/json"},
      body:JSON.stringify({id,status,response})
    });
    const result=await readApiJson<{ok?:true;feedback?:Pick<PilotFeedback,"id"|"response"|"status"|"updated_at">}>(request,"L’enregistrement a échoué. Réessayez.");
    const feedback=result.feedback;
    if(!result.ok||!feedback||feedback.id!==id)throw new Error("Le serveur n’a pas confirmé la mise à jour. Actualisez avant de réessayer.");
    setData(old=>old?{...old,feedback:old.feedback.map(item=>item.id===id?{...item,...feedback}:item)}:old);
    return feedback;
  };

  const createInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    setInviteState("sending");
    try {
      const response = await fetch("/api/beta-invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: inviteEmail }) });
      const result = await readApiJson<{ code?: string }>(response, "Impossible de créer cette invitation. Réessayez.");
      if (!result.code) throw new Error("Le code n’a pas été créé.");
      setInviteCode(result.code);
      setInviteCopied(false);
      setInviteState("idle");
    } catch { setInviteState("error"); }
  };

  const createPasswordReset = async (event: React.FormEvent) => {
    event.preventDefault(); setResetState("sending"); setResetCode("");
    try {
      const response = await fetch("/api/password-resets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: resetEmail }) });
      const result = await readApiJson<{ code?: string }>(response, "Impossible de créer ce code.");
      if (!result.code) throw new Error("Code absent");
      setResetCode(result.code); setResetState("idle");
    } catch { setResetState("error"); }
  };

  const openCount =
    data?.feedback.filter((x) => x.status !== "resolved").length ?? "—";

  const registrationUrl = inviteCode && typeof window !== "undefined"
    ? `${window.location.origin}/connexion?mode=register&invitation=${encodeURIComponent(inviteCode)}&email=${encodeURIComponent(inviteEmail)}`
    : "";
  const invitationMessage = `Bonjour 👋\n\nVous êtes invité(e) à tester BARAFOR, l'application simple pour gérer votre boutique.\n\nOuvrez ce lien : ${registrationUrl}\n\nVotre e-mail : ${inviteEmail}\nVotre code personnel : ${inviteCode}\n\nLe code expire dans 14 jours et ne fonctionne qu'avec cette adresse. Ne le partagez pas.`;

  return (
    <div className="pilot-dashboard">
      {!feedbackOnly&&<><section className="pilot-hero">
        <div>
          <p className="eyebrow">PILOTE FERMÉ · 7 DERNIERS JOURS</p>
          <h2>Le terrain, en un coup d&rsquo;œil.</h2>
          <p>
            Suivez l&rsquo;adoption et traitez les retours avant
            d&rsquo;élargir l&rsquo;accès.
          </p>
        </div>
        <span>Accès propriétaire</span>
      </section>

      <section className="pilot-metrics">
        <article>
          <small>Boutiques configurées</small>
          <strong>{data?.shops ?? "—"}</strong>
          <p>Cible pilote : 3 à 5</p>
        </article>
        <article>
          <small>Pilotes actifs</small>
          <strong>{data?.activeUsers ?? "—"}</strong>
          <p>Au moins une opération</p>
        </article>
        <article>
          <small>Opérations récentes</small>
          <strong>{data?.events ?? "—"}</strong>
          <p>Cible : 100 opérations</p>
        </article>
        <article>
          <small>Retours ouverts</small>
          <strong>{openCount}</strong>
          <p>À traiter avant extension</p>
        </article>
      </section>

      <section className="panel launch-checklist">
        <div className="section-title">
          <div>
            <p className="eyebrow">CHECKLIST DE LANCEMENT</p>
            <h2>Ouverture aux premiers pilotes</h2>
          </div>
        </div>
        <div>
          <span className="done">✓ Version privée et données séparées</span>
          <span className="done">✓ Journal, sauvegarde et support</span>
          <span>○ Ajouter 3 à 5 adresses e-mail</span>
          <span>○ Faire une session guidée par commerçant</span>
          <span>○ Revue après 100 opérations réelles</span>
        </div>
      </section>

      <section className="panel beta-invite-card">
        <div>
          <p className="eyebrow">ACCÈS À LA BÊTA</p>
          <h2>Inviter un commerçant</h2>
          <p>Le code fonctionne pendant 14 jours et uniquement avec l&rsquo;adresse indiquée.</p>
          <ol className="invite-steps"><li>Entrez son adresse e-mail.</li><li>Créez son code personnel.</li><li>Copiez le message et envoyez-le par WhatsApp, SMS ou e-mail.</li></ol>
        </div>
        <form onSubmit={createInvite}>
          <label>Adresse e-mail du testeur<input required type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="testeur@exemple.com" /></label>
          <button className="solid-button" type="submit" disabled={inviteState === "sending"}>{inviteState === "sending" ? "Création…" : "Créer l’invitation"}</button>
        </form>
        {inviteCode && <div className="invite-result" role="status"><div><span>Code personnel créé</span><strong>{inviteCode}</strong><small>Le lien remplit déjà le code et l&rsquo;e-mail du testeur.</small></div><div className="invite-actions"><button type="button" onClick={() => navigator.clipboard?.writeText(inviteCode)}>Copier seulement le code</button><button type="button" onClick={async () => { await navigator.clipboard?.writeText(invitationMessage); setInviteCopied(true); }}>{inviteCopied ? "Message copié ✓" : "Copier le message complet"}</button></div></div>}
        {inviteState === "error" && <p className="restore-error">Impossible de créer cette invitation.</p>}
      </section>

      <section className="panel beta-invite-card recovery-card">
        <div><p className="eyebrow">AIDE À LA CONNEXION</p><h2>Créer un code de récupération</h2><p>À utiliser uniquement après avoir vérifié l’identité du testeur. Le code expire après 30 minutes et ne fonctionne qu’une fois.</p></div>
        <form onSubmit={createPasswordReset}><label>Adresse e-mail du compte<input required type="email" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} placeholder="testeur@exemple.com" /></label><button className="solid-button" type="submit" disabled={resetState === "sending"}>{resetState === "sending" ? "Création…" : "Créer le code"}</button></form>
        {resetCode && <div className="invite-result" role="status"><div><span>Code de récupération</span><strong>{resetCode}</strong><small>À saisir dans « J’ai oublié mon mot de passe ».</small></div><div className="invite-actions"><button type="button" onClick={() => navigator.clipboard?.writeText(`Bonjour, voici votre code BARAFOR : ${resetCode}\n\nOuvrez ${window.location.origin}/connexion?mode=reset&email=${encodeURIComponent(resetEmail)} puis choisissez un nouveau mot de passe. Ce code expire dans 30 minutes et ne fonctionne qu’une fois.`)}>Copier le message</button></div></div>}
        {resetState === "error" && <p className="restore-error">Compte introuvable ou code impossible à créer.</p>}
      </section>

      </>}
      <section className="panel feedback-inbox">
        <div className="section-title">
          <div>
            <p className="eyebrow">BOÎTE DE RÉCEPTION</p>
            <h2>Retours des pilotes</h2>
          </div>
        </div>
        <p>La réponse est visible dans la boutique du testeur, sous Aide → Vos messages et nos réponses. Aucun e-mail ni SMS n’est envoyé.</p>
        {loadError&&<p className="restore-error" role="alert">{loadError}</p>}
        {!data&&!loadError&&<p role="status">Chargement des retours…</p>}
        <button className="outline-button" type="button" onClick={()=>setRefresh(n=>n+1)}>Actualiser les retours</button>
        {data?.feedback.map((item) => <FeedbackAdminItem key={item.id} item={item} onSave={update} />)}
        {data?.feedback.length === 0 && (
          <div className="journal-empty">
            Aucun retour pour le moment. Les retours des pilotes apparaîtront
            ici.
          </div>
        )}
      </section>
    </div>
  );
}

function FeedbackAdminItem({ item, onSave }: {
  item:PilotFeedback;
  onSave:(id:number,status:PilotFeedback["status"],response:string)=>Promise<Pick<PilotFeedback,"id"|"response"|"status"|"updated_at">>;
}) {
  const [status, setStatus] = useState(item.status);
  const [response, setResponse] = useState(item.response || "");
  const [saving,setSaving]=useState(false);
  const [failure,setFailure]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const pending=useRef(false);
  const hasAnswer=Boolean(response.trim())&&response.trim()!==(item.response||"");
  async function save(e:React.FormEvent){
    e.preventDefault();
    if(pending.current||(!hasAnswer&&status===item.status))return;
    pending.current=true;setSaving(true);setFailure("");setConfirmation("");
    try{
      const saved=await onSave(item.id,status,hasAnswer?response:"");
      setStatus(saved.status);setResponse(saved.response||"");
      setConfirmation(hasAnswer?"Réponse enregistrée. Le testeur peut la lire dans Boutique → Aide.":"Statut mis à jour.");
    } catch(e) {
      setFailure(e instanceof Error?e.message:"L’enregistrement a échoué. Réessayez.");
    } finally {
      pending.current=false;setSaving(false);
    }
  }
  return <article>
    <span className={`feedback-status ${item.status}`}>{item.status === "new" ? "Nouveau" : item.status === "reviewing" ? "En cours" : "Résolu"}</span>
    <div><b>{item.category}</b><p>{item.message}</p><small>{item.owner_email} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(`${item.created_at}Z`))}</small></div>
    <form className="feedback-answer" onSubmit={save}>
      <label>Réponse au testeur<textarea disabled={saving} maxLength={2000} value={response} onChange={e=>{setResponse(e.target.value);setConfirmation("");}} placeholder="Expliquez la solution ou la prochaine étape." /></label>
      <select disabled={saving} aria-label="Statut du retour" value={status} onChange={e=>{setStatus(e.target.value as PilotFeedback["status"]);setConfirmation("");}}><option value="new">Nouveau</option><option value="reviewing">En cours</option><option value="resolved">Résolu</option></select>
      <button className="outline-button" type="submit" disabled={saving||(!hasAnswer&&status===item.status)}>{saving?"Enregistrement…":"Envoyer la réponse"}</button>
      {confirmation&&<p className="support-success" role="status">{confirmation}</p>}
      {failure&&<p className="restore-error" role="alert">{failure} Votre texte reste dans le champ.</p>}
    </form>
  </article>;
}
