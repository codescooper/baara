"use client";

import { FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readApiJson } from "../lib/http";
import { legalComplete } from "../lib/legal-info";

type Mode = "login" | "register" | "reset";

const googleErrors: Record<string, string> = {
  unavailable: "La connexion Google n’est pas encore configurée.",
  cancelled: "Connexion Google annulée. Vous pouvez réessayer.",
  invalid_response: "Google n’a pas renvoyé les informations attendues.",
  expired: "La demande Google a expiré. Recommencez la connexion.",
  account_missing: "Aucun compte BARAFOR ne correspond à cette adresse Google. Créez d’abord votre compte avec votre invitation.",
  invite_required: "Saisissez votre code d’invitation avant de continuer avec Google.",
  invite_invalid: "Cette invitation est invalide, expirée ou prévue pour une autre adresse Google.",
  failed: "La connexion Google a rencontré un problème. Réessayez.",
};

const subscribeHydration=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;

export default function LocalSignIn({ signedOut, sessionExpired, initialMode, returnTo, invitation, initialEmail, initialResetCode, switchingAccount, googleError, googleEnabled }: { signedOut: boolean; sessionExpired: boolean; initialMode: Mode; returnTo: string; invitation: string; initialEmail: string; initialResetCode: string; switchingAccount: boolean; googleError: string; googleEnabled: boolean }) {
  const router = useRouter();
  const hydrated=useSyncExternalStore(subscribeHydration,clientReady,serverReady);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (initialMode !== "reset" || !initialEmail || !initialResetCode) return;
    const clean = `/connexion?mode=reset&email=${encodeURIComponent(initialEmail)}&code=${encodeURIComponent(initialResetCode)}&return_to=${encodeURIComponent(returnTo)}`;
    window.history.replaceState(null, "", clean);
  }, [initialEmail, initialMode, initialResetCode, returnTo]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setPending(true);

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (mode !== "login" && password !== String(form.get("confirmation") ?? "")) {
      setError("Les deux mots de passe ne correspondent pas.");
      setPending(false);
      return;
    }

    try {
      const endpoint = mode === "login" ? "login" : mode === "register" ? "register" : "reset-password";
      const response = await fetch(`/api/auth/${endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password, inviteCode: form.get("inviteCode"), code: form.get("resetCode") }),
      });
      await readApiJson<{ ok?: boolean }>(response, mode === "login" ? "Connexion impossible. Vérifiez vos informations." : mode === "register" ? "Impossible de créer le compte. Réessayez." : "Impossible de changer le mot de passe.");
      router.replace(returnTo);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Connexion impossible");
      setPending(false);
    }
  };

  const changeMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError("");
  };

  const continueWithGoogle = () => {
    setError("");
    const params = new URLSearchParams({ mode, return_to: returnTo });
    if (mode === "register") {
      const inviteCode = String(new FormData(formRef.current || undefined).get("inviteCode") || "").trim();
      if (!inviteCode) {
        setError("Saisissez votre code d’invitation, puis appuyez de nouveau sur Continuer avec Google.");
        formRef.current?.querySelector<HTMLInputElement>('input[name="inviteCode"]')?.focus();
        return;
      }
      params.set("invitation", inviteCode);
    }
    window.location.assign(new URL(`/api/auth/google/start?${params}`, window.location.origin).toString());
  };

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="auth-back" href="/">← Retour à l’accueil</Link>
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">B</span>
          <div><strong>BARAFOR</strong><small>Votre boutique, votre espace.</small></div>
        </div>
        <p className="eyebrow">GESTION SÉCURISÉE</p>
        <h1 id="auth-title">
          {mode === "login" ? "Retrouvez votre boutique" : mode === "register" ? "Créez votre compte" : "Choisissez un nouveau mot de passe"}
        </h1>
        <p>
          {mode === "login"
            ? "Connectez-vous pour retrouver vos ventes, votre stock et vos crédits."
            : mode === "register" ? "Un compte personnel suffit pour créer et gérer votre boutique Barafor." : initialResetCode ? "Le lien est reconnu. Choisissez maintenant votre nouveau mot de passe." : "Entrez le code de récupération transmis par l’équipe BARAFOR."}
        </p>

        {mode !== "reset" ? <div className="auth-tabs" role="tablist" aria-label="Type d’accès">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>Connexion</button>
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")}>Créer un compte</button>
        </div> : <button className="auth-back reset-back" type="button" onClick={() => changeMode("login")}>← Revenir à la connexion</button>}

        {signedOut && <p className="auth-success" role="status">Vous êtes bien déconnecté.</p>}
        {sessionExpired && <p className="auth-notice" role="status"><b>Votre session a expiré.</b><br />Reconnectez-vous : BARAFOR vous ramènera à la gestion de l’équipe.</p>}
        {switchingAccount && mode === "reset" && <p className="auth-notice" role="status">Ce lien va ouvrir le compte <b>{initialEmail}</b> sur cet appareil.</p>}
        {(error || googleError) && <p className="auth-error" role="alert">{error || googleErrors[googleError] || "Connexion Google impossible."}</p>}

        {mode !== "reset" && googleEnabled && <>
          <button className="google-auth-button" type="button" onClick={continueWithGoogle}>
            <span aria-hidden="true">G</span> Continuer avec Google
          </button>
          <div className="auth-separator"><span>ou avec votre mot de passe</span></div>
        </>}

        <form ref={formRef} method="post" className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label>Nom complet
              <input name="name" type="text" autoComplete="name" minLength={2} maxLength={80} required />
            </label>
          )}
          {mode === "reset" && !initialResetCode && (
            <label>Code de récupération
              <input name="resetCode" type="text" autoComplete="one-time-code" placeholder="RESET-XXXX-XXXX-XXXX-XXXX" required />
              <small className="field-help">Ce code ne fonctionne qu’une fois et pendant une durée limitée.</small>
            </label>
          )}
          {mode === "reset" && initialResetCode && <input name="resetCode" type="hidden" value={initialResetCode} />}
          {mode === "register" && (
            <label>Code d&rsquo;invitation bêta
              <input name="inviteCode" type="text" defaultValue={invitation} autoComplete="one-time-code" placeholder="BARAFOR-XXXX-XXXX-XXXX" aria-describedby="invite-help" required />
              <small id="invite-help" className="field-help">Ce code vous est envoyé par l&rsquo;équipe BARAFOR. Il protège les données du groupe pilote.</small>
            </label>
          )}
          {mode === "reset" && initialEmail ? <><input name="email" type="hidden" value={initialEmail} /><div className="activation-account"><small>Compte à activer</small><strong>{initialEmail}</strong><span>✓ Lien reconnu</span></div></> : <label>Adresse e-mail
            <input name="email" type="email" autoComplete="email" maxLength={160} defaultValue={initialEmail} required />
          </label>}
          <label>Mot de passe
            <input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} maxLength={128} aria-describedby={mode !== "login" ? "password-help" : undefined} required />
          </label>
          <button className="show-password" type="button" onClick={() => setShowPassword(value => !value)}>{showPassword ? "🙈 Cacher le mot de passe" : "👁 Afficher le mot de passe"}</button>
          {mode !== "login" && <small id="password-help" className="field-help">Choisissez au moins 8 caractères. Évitez votre nom et votre numéro de téléphone.</small>}
          {mode !== "login" && (
            <label>Confirmer le mot de passe
              <input name="confirmation" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} required />
            </label>
          )}
          {mode === "register" && legalComplete() && <p className="legal-consent">En créant un compte, vous acceptez les <Link href="/conditions" target="_blank">conditions d’utilisation</Link> et la <Link href="/confidentialite" target="_blank">politique de confidentialité</Link>.</p>}
          <button className="confirm" type="submit" disabled={pending||!hydrated}>
            {pending ? "Patientez…" : mode === "login" ? "Se connecter" : mode === "register" ? "Créer mon compte" : "Changer mon mot de passe"}
          </button>
        </form>
        {mode === "login" && <button className="forgot-password" type="button" onClick={() => changeMode("reset")}>J’ai oublié mon mot de passe</button>}
        <small>{mode === "reset" ? "Vous serez reconnecté automatiquement après le changement." : "Chaque compte possède ses propres données et sa propre boutique."}</small>
      </section>
    </main>
  );
}
