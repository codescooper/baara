import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { LEGAL, legalComplete } from "../lib/legal-info";

// Shared frame of the legal pages (AUDIT P0-8): readable without an account.
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  // Draft until the publisher's identity is filled in app/lib/legal-info.ts: 404, not « à compléter ».
  if (!legalComplete()) notFound();
  return (
    <main className="landing legal-page">
      <nav className="landing-nav"><Link className="landing-brand" href="/"><span className="brand-mark">B</span><b>BARAFOR</b></Link></nav>
      <article className="legal-body">
        <h1>{title}</h1>
        <p className="legal-updated">Dernière mise à jour : {LEGAL.updatedOn}</p>
        {children}
      </article>
      <LegalLinks />
    </main>
  );
}

export function LegalLinks() {
  // Hidden until the publisher's identity is complete: no public page says « à compléter ».
  if (!legalComplete()) return null;
  return <nav className="legal-links" aria-label="Informations légales">
    <Link href="/mentions-legales">Mentions légales</Link>
    <Link href="/confidentialite">Confidentialité</Link>
    <Link href="/conditions">Conditions d’utilisation</Link>
  </nav>;
}
