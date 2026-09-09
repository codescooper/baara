"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { readApiJson } from "../lib/http";

type Mode = "login" | "register";

export default function LocalSignIn({ signedOut, initialMode, returnTo, invitation, initialEmail }: { signedOut: boolean; initialMode: Mode; returnTo: string; invitation: string; initialEmail: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setPending(true);

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (mode === "register" && password !== String(form.get("confirmation") ?? "")) {
      setError("Les deux mots de passe ne correspondent pas.");
      setPending(false);
      return;
    }

    try {
      const response = await fetch(`/api/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password, inviteCode: form.get("inviteCode") }),
      });
      await readApiJson<{ ok?: boolean }>(response, mode === "login" ? "Connexion impossible. Vérifiez vos informations." : "Impossible de créer le compte. Réessayez.");
      window.location.assign(returnTo);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Connexion impossible");
      setPending(false);
    }
  };

  const changeMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError("");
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
          {mode === "login" ? "Retrouvez votre boutique" : "Créez votre compte"}
        </h1>
        <p>
          {mode === "login"
            ? "Connectez-vous pour retrouver vos ventes, votre stock et vos crédits."
            : "Un compte personnel suffit pour créer et gérer votre boutique Barafor."}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Type d’accès">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>Connexion</button>
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")}>Créer un compte</button>
        </div>

        {signedOut && <p className="auth-success" role="status">Vous êtes bien déconnecté.</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label>Nom complet
              <input name="name" type="text" autoComplete="name" minLength={2} maxLength={80} required />
            </label>
          )}
          {mode === "register" && (
            <label>Code d&rsquo;invitation bêta
              <input name="inviteCode" type="text" defaultValue={invitation} autoComplete="one-time-code" placeholder="BARAFOR-XXXX-XXXX-XXXX" aria-describedby="invite-help" required />
              <small id="invite-help" className="field-help">Ce code vous est envoyé par l&rsquo;équipe BARAFOR. Il protège les données du groupe pilote.</small>
            </label>
          )}
          <label>Adresse e-mail
            <input name="email" type="email" autoComplete="email" maxLength={160} defaultValue={initialEmail} required />
          </label>
          <label>Mot de passe
            <input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} maxLength={128} aria-describedby={mode === "register" ? "password-help" : undefined} required />
          </label>
          <button className="show-password" type="button" onClick={() => setShowPassword(value => !value)}>{showPassword ? "🙈 Cacher le mot de passe" : "👁 Afficher le mot de passe"}</button>
          {mode === "register" && <small id="password-help" className="field-help">Choisissez au moins 8 caractères. Évitez votre nom et votre numéro de téléphone.</small>}
          {mode === "register" && (
            <label>Confirmer le mot de passe
              <input name="confirmation" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} required />
            </label>
          )}
          <button className="confirm" type="submit" disabled={pending}>
            {pending ? "Patientez…" : mode === "login" ? "Se connecter" : "Créer mon compte"}
          </button>
        </form>
        <small>Chaque compte possède ses propres données et sa propre boutique.</small>
      </section>
    </main>
  );
}
