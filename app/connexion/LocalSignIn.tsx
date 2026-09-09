"use client";

import { FormEvent, useEffect } from "react";

const LOCAL_AUTH_COOKIE = "baara-local-auth";

export default function LocalSignIn({ signedOut }: { signedOut: boolean }) {
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    if (search.get("deconnexion") !== "1") return;

    document.cookie = `${LOCAL_AUTH_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
    window.history.replaceState({}, "", "/connexion");
  }, []);

  const signIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    document.cookie = `${LOCAL_AUTH_COOKIE}=active; Path=/; SameSite=Lax`;
    window.location.assign("/");
  };

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <span className="brand-mark" aria-hidden="true">B</span>
        <p className="eyebrow">BAARA · VERSION LOCALE</p>
        <h1 id="auth-title">Connexion à votre espace</h1>
        <p>
          Cette session locale conserve les données sur cet ordinateur et sert
          aux essais avant la mise en ligne.
        </p>
        {signedOut && (
          <p className="auth-success" role="status">Vous êtes déconnecté.</p>
        )}
        <form onSubmit={signIn}>
          <button className="confirm" type="submit">Se connecter</button>
        </form>
        <small>Profil de test : Session locale</small>
      </section>
    </main>
  );
}
