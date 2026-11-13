import { env } from "../../server/runtime.ts";
import Link from "next/link";
import { requireChatGPTUser } from "../chatgpt-auth";
import { geniusPayConfigured } from "../lib/geniuspay";
import ActivateButton from "./ActivateButton";
import { getShopAccess, isShopAccessDenied } from "../lib/shop-access";
import SuspendedAccessNotice from "../components/SuspendedAccessNotice";

export const dynamic = "force-dynamic";

type Subscription = { status: string; current_period_end: string | null; monthly_amount: number; currency: string };

export default async function AbonnementPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const user = await requireChatGPTUser("/abonnement");
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return <SuspendedAccessNotice message={access.message} />;
  if (!access.permissions.manageSubscription) return <main className="billing-shell"><section className="billing-layout"><div className="billing-copy"><p className="landing-kicker">ACCÈS RÉSERVÉ</p><h1>L’abonnement est géré par le propriétaire.</h1><p>Vous pouvez continuer à travailler dans la boutique avec votre profil actuel.</p><Link className="landing-primary" href="/boutique">Retour à la boutique</Link></div></section></main>;
  const subscription = await env.DB.prepare("SELECT status, current_period_end, monthly_amount, currency FROM subscriptions WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<Subscription>();
  const params = await searchParams;
  const active = subscription?.status === "active" && (!subscription.current_period_end || new Date(subscription.current_period_end) > new Date());
  const expires = subscription?.current_period_end ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(subscription.current_period_end)) : null;

  return <main className="billing-shell">
    <nav className="billing-nav"><Link className="landing-brand" href="/"><span className="brand-mark">B</span><b>BARAFOR</b></Link><Link href="/boutique">← Retour à ma boutique</Link></nav>
    <section className="billing-layout">
      <div className="billing-copy"><p className="landing-kicker">ABONNEMENT BOUTIQUE</p><h1>{active ? "Votre boutique est active." : "Activez toutes les fonctions BARAFOR."}</h1><p>Un abonnement simple pour enregistrer vos ventes, suivre votre stock et conserver vos données en sécurité.</p>
        {params.paiement === "succes" && !active && <div className="billing-notice">Paiement transmis. Nous attendons la confirmation sécurisée de GeniusPay.</div>}
        <div className={`billing-status ${active ? "active" : "pending"}`}><span>{active ? "✓" : "○"}</span><div><small>STATUT ACTUEL</small><b>{active ? "Boutique active" : "Activation en attente"}</b>{expires && <p>Valable jusqu’au {expires}</p>}</div></div>
      </div>
      <div className="billing-plans"><article className="billing-plan"><small>BARAFOR BOUTIQUE</small><strong>10 000 <b>FCFA</b></strong><p>par mois</p><ul><li>✓ Caisse et reçus</li><li>✓ Gestion du stock</li><li>✓ Dépenses et crédits</li><li>✓ Synchronisation sécurisée</li><li>✓ Historique des opérations</li></ul>{active ? <Link className="landing-secondary" href="/boutique">Ouvrir ma boutique</Link> : geniusPayConfigured() ? <ActivateButton /> : <><button className="landing-primary billing-button" disabled>GeniusPay à configurer</button><p className="billing-help">Ajoutez les clés sandbox GeniusPay au serveur pour tester l’activation.</p></>}<small>Paiement traité sur la page sécurisée GeniusPay.</small></article><article className="billing-plan plus-plan"><small>BARRA+FORT</small><strong>Sur devis</strong><p>une proposition adaptée à votre organisation</p><ul><li>✓ Modules métier spécifiques</li><li>✓ Privilèges temporaires</li><li>✓ Rapports d’intervention</li><li>✓ Intégrations et accompagnement</li></ul><Link className="landing-primary" href="/boutique?view=aide&demande=barra-fort">Décrire mon besoin</Link><small>Le devis est préparé au cas par cas.</small></article></div>
    </section>
  </main>;
}
