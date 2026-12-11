import { env } from "../../server/runtime.ts";
import Link from "next/link";
import { requireChatGPTUser } from "../chatgpt-auth";
import { geniusPayConfigured } from "../lib/geniuspay";
import ActivateButton from "./ActivateButton";
import { getShopAccess, isShopAccessDenied } from "../lib/shop-access";
import SuspendedAccessNotice from "../components/SuspendedAccessNotice";
import { ShopSwitcher } from "../components/ShopSwitcher";

export const dynamic = "force-dynamic";

type Subscription = { status: string; current_period_end: string | null; monthly_amount: number; currency: string };

export default async function AbonnementPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const user = await requireChatGPTUser("/abonnement");
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return <SuspendedAccessNotice message={access.message} />;
  // Billing is per shop (decided 2026-12-11): this page is about the open shop, named, and
  // offers the shop switcher so an unpaid shop never locks anyone out of the others.
  const subscription = await env.DB.prepare("SELECT status, current_period_end, monthly_amount, currency FROM subscriptions WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<Subscription>();
  const shopRow = await env.DB.prepare("SELECT json_extract(payload, '$.shop.name') AS name FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ name: string | null }>();
  const shopName = shopRow?.name || "Votre boutique";
  const active = subscription?.status === "active" && (!subscription.current_period_end || new Date(subscription.current_period_end) > new Date());
  const enforced = process.env.BAARA_BILLING_ENFORCED === "true";
  if (!access.permissions.manageSubscription) return <main className="billing-shell"><section className="billing-layout"><div className="billing-copy"><p className="landing-kicker">ACCÈS RÉSERVÉ · {shopName.toUpperCase()}</p>
    {active || !enforced
      ? <><h1>L’abonnement est géré par le propriétaire.</h1><p>Vous pouvez continuer à travailler dans « {shopName} » avec votre profil actuel.</p><Link className="landing-primary" href="/boutique">Retour à la boutique</Link></>
      : <><h1>« {shopName} » n’est pas encore activée.</h1><p>Le propriétaire doit régler l’abonnement de ce magasin. Prévenez-le ; vos données restent en sécurité en attendant.</p></>}
    <ShopSwitcher online compact /></div></section></main>;
  const params = await searchParams;
  const expires = subscription?.current_period_end ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(subscription.current_period_end)) : null;

  return <main className="billing-shell">
    <nav className="billing-nav"><Link className="landing-brand" href="/"><span className="brand-mark">B</span><b>BARAFOR</b></Link><Link href="/boutique">← Retour à ma boutique</Link></nav>
    <section className="billing-layout">
      <div className="billing-copy"><p className="landing-kicker">ABONNEMENT · {shopName.toUpperCase()}</p><h1>{active ? `« ${shopName} » est active.` : `Activez « ${shopName} ».`}</h1><p>L’abonnement est propre à chaque magasin : ce paiement active « {shopName} » uniquement. Pour un autre magasin, ouvrez-le avec le sélecteur ci-dessous.</p>
        <ShopSwitcher online compact />
        {params.paiement === "succes" && !active && <div className="billing-notice">Paiement transmis. Nous attendons la confirmation sécurisée de GeniusPay.</div>}
        <div className={`billing-status ${active ? "active" : "pending"}`}><span>{active ? "✓" : "○"}</span><div><small>STATUT ACTUEL</small><b>{active ? "Boutique active" : "Activation en attente"}</b>{expires && <p>Valable jusqu’au {expires}</p>}</div></div>
      </div>
      <div className="billing-plans"><article className="billing-plan"><small>BARAFOR BOUTIQUE</small><strong>10 000 <b>FCFA</b></strong><p>par magasin et par mois</p><ul><li>✓ Caisse et reçus</li><li>✓ Gestion du stock</li><li>✓ Dépenses et crédits</li><li>✓ Synchronisation sécurisée</li><li>✓ Historique des opérations</li></ul>{active ? <Link className="landing-secondary" href="/boutique">Ouvrir « {shopName} »</Link> : geniusPayConfigured() ? <ActivateButton /> : <><button className="landing-primary billing-button" disabled>GeniusPay à configurer</button><p className="billing-help">Ajoutez les clés sandbox GeniusPay au serveur pour tester l’activation.</p></>}<small>Paiement traité sur la page sécurisée GeniusPay.</small></article><article className="billing-plan plus-plan"><small>BARRA+FORT</small><strong>Sur devis</strong><p>une proposition adaptée à votre organisation</p><ul><li>✓ Modules métier spécifiques</li><li>✓ Privilèges temporaires</li><li>✓ Rapports d’intervention</li><li>✓ Intégrations et accompagnement</li></ul><Link className="landing-primary" href="/boutique?view=aide&demande=barra-fort">Décrire mon besoin</Link><small>Le devis est préparé au cas par cas.</small></article></div>
    </section>
  </main>;
}
