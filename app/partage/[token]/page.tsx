import { env } from "../../../server/runtime.ts";
import { notFound } from "next/navigation";
import type { AppState } from "../../lib/sync";
import { money, todaysExpenses, todaysSales } from "../../lib/utils";

export const dynamic = "force-dynamic";

export default async function SharedShopPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/i.test(token)) notFound();
  const row = await env.DB.prepare("SELECT s.payload, s.updated_at FROM shop_share_links l JOIN user_snapshots s ON s.owner_id=l.owner_id WHERE l.token=? AND l.enabled=1 LIMIT 1").bind(token).first<{ payload: string; updated_at: string }>();
  if (!row) notFound();
  let state: AppState;
  try { state = JSON.parse(row.payload) as AppState; } catch { notFound(); }
  if (!state.shop) notFound();

  const sales = todaysSales(state.sales || []).filter((sale) => !sale.cancelled);
  const expenses = todaysExpenses(state.expenses || []);
  const revenue = sales.reduce((sum, sale) => sum + sale.total, 0);
  const spent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const cashBalance = revenue - spent;
  const lowStock = (state.products || []).filter((product) => product.stock <= product.min);
  const credit = (state.credits || []).reduce((sum, item) => sum + Math.max(0, item.amount - item.paid), 0);
  const decisions = [
    lowStock.length ? `${lowStock.length} produit(s) à réapprovisionner.` : "Le stock ne présente pas d’alerte urgente.",
    credit > 0 ? `${money(credit, state.shop.currency)} restent à récupérer auprès des clients.` : "Aucun crédit client en attente.",
    cashBalance < 0 ? "Les sorties de caisse dépassent les encaissements aujourd’hui." : sales.length ? "Les encaissements du jour couvrent les dépenses enregistrées." : "Aucune vente n’a encore été enregistrée aujourd’hui.",
  ];
  const updatedAt = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(row.updated_at) ? row.updated_at : `${row.updated_at.replace(" ", "T")}Z`);

  return <main className="public-health">
    <header><span className="brand-mark">B</span><div><small>TABLEAU PARTAGÉ · LECTURE SEULE</small><h1>{state.shop.name}</h1><p>Mis à jour le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(updatedAt)}</p></div></header>
    <section className="health-summary"><div><small>Chiffre d&rsquo;affaires du jour</small><strong>{money(revenue, state.shop.currency)}</strong><span>{sales.length} vente(s)</span></div><div><small>Solde de caisse estimé</small><strong>{money(cashBalance, state.shop.currency)}</strong><span>Encaissements moins dépenses, sans révéler la marge</span></div></section>
    <section className="health-kpis"><article><small>Dépenses du jour</small><strong>{money(spent, state.shop.currency)}</strong></article><article><small>Crédits à récupérer</small><strong>{money(credit, state.shop.currency)}</strong></article><article><small>Produits en alerte</small><strong>{lowStock.length}</strong></article><article><small>Produits suivis</small><strong>{state.products?.length || 0}</strong></article></section>
    <section className="health-decisions"><p className="eyebrow">À DÉCIDER</p><h2>Les priorités du moment</h2>{decisions.map((decision, index) => <article key={decision}><span>{index + 1}</span><p>{decision}</p></article>)}</section>
    <footer>Ce tableau ne permet aucune modification. Les chiffres dépendent des opérations enregistrées dans BARAFOR.</footer>
  </main>;
}
