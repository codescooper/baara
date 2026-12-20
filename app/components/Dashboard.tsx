"use client";

import { View, Product, ShopPermissions } from "../types";
import { money } from "../lib/utils";
import { ProductVisual } from "./ProductVisual";
import { ShopSetupChecklist } from "./ShopSetupChecklist";

type Props = {
  salesTotal: number;
  purchaseCost: number;
  grossProfit: number;
  expensesTotal: number;
  profit: number;
  salesCount: number;
  avgBasket: number;
  low: Product[];
  onView: (v: View) => void;
  onSpeak: () => void;
  currency: string;
  productCount: number;
  showSensitiveFinance: boolean;
  permissions: ShopPermissions;
  setupSaleCount: number;
  setupExpenseCount: number;
  setupCreditCount: number;
  seenGuides: View[];
  onStartGuide: (view: View) => void;
};

export function Dashboard({ salesTotal, purchaseCost, grossProfit, expensesTotal, profit, salesCount, avgBasket, low, onView, onSpeak, currency, productCount, showSensitiveFinance, permissions, setupSaleCount, setupExpenseCount, setupCreditCount, seenGuides, onStartGuide }: Props) {
  const nextStep = productCount === 0 && permissions.manageCatalog ? "stock" : salesCount === 0 && permissions.sell ? "caisse" : null;
  const grossMarginRate = salesTotal > 0 ? Math.round((grossProfit / salesTotal) * 100) : 0;
  return (
    <div className="page-grid">
      {permissions.manageCatalog && <ShopSetupChecklist productCount={productCount} saleCount={setupSaleCount} expenseCount={setupExpenseCount} creditCount={setupCreditCount} seenGuides={seenGuides} permissions={permissions} onStart={onStartGuide} />}
      {nextStep && <section className="getting-started" aria-labelledby="getting-started-title">
        <div><span className="guide-icon">👋</span><div><p className="eyebrow">ON AVANCE ENSEMBLE</p><h2 id="getting-started-title">{nextStep === "stock" ? "1. Ajoutez votre premier produit" : "2. Enregistrez votre première vente"}</h2><p>{nextStep === "stock" ? "Indiquez son nom, son prix et la quantité disponible." : "Touchez les produits vendus, puis confirmez le paiement."}</p></div></div>
        <button onClick={() => onView(nextStep)}>{nextStep === "stock" ? "Ajouter un produit" : "Faire une vente"} →</button>
      </section>}
      {permissions.viewDailyBalance ? <section className="hero-card">
        <div>
          <span className="pill">AUJOURD&rsquo;HUI</span>
          <p>Chiffre d&rsquo;affaires</p>
          <strong>{money(salesTotal, currency)}</strong>
          {showSensitiveFinance && <div className="hero-finance-strip">
            <span><small>Coût d&rsquo;achat</small><b>{money(purchaseCost, currency)}</b></span>
            <span><small>Bénéfice brut</small><b>{money(grossProfit, currency)}</b></span>
          </div>}
        </div>
        <button className="listen" onClick={onSpeak}>
          <span>◖))</span>
          <div>
            <b>Écouter mon résumé</b>
            <small>{showSensitiveFinance ? "Ventes, dépenses et bénéfice" : "Ventes et mouvements de caisse"}</small>
          </div>
        </button>
      </section> : <section className="hero-card stock-role-hero"><div><span className="pill">VOTRE MISSION</span><p>Produits suivis dans la boutique</p><strong>{productCount}</strong></div><button className="listen" onClick={() => onView("stock")}><span>▤</span><div><b>Ouvrir le stock</b><small>Vérifier les quantités et les alertes</small></div></button></section>}

      <section className="quick-actions">
        {permissions.sell && <button className="primary-action" onClick={() => onView("caisse")}>
          <span>⌗</span>
          <div>
            <b>Faire une vente</b>
            <small>Rechercher ou choisir un produit</small>
          </div>
          <em>→</em>
        </button>}
        {permissions.viewStock && <button onClick={() => onView("stock")}>
          <span>＋</span>
          <div>
            <b>{permissions.manageCatalog ? "Ajouter un produit" : "Consulter le stock"}</b>
            <small>{permissions.manageCatalog ? "Nom, prix et quantité" : "Voir les quantités disponibles"}</small>
          </div>
          <em>→</em>
        </button>}
        {permissions.manageExpenses && <button onClick={() => onView("depenses")}>
          <span>↗</span>
          <div>
            <b>Noter une dépense</b>
            <small>Montant et catégorie</small>
          </div>
          <em>→</em>
        </button>}
      </section>

      {process.env.NEXT_PUBLIC_BAARA_BETA_MODE !== "false" && <section className="beta-companion">
        <div><span aria-hidden="true">💬</span><div><p className="eyebrow">VOUS NOUS AIDEZ À ADAPTER BARAFOR</p><h2>Quelque chose vous bloque ou manque ?</h2><p>Dites-le avec vos propres mots. Même un message très court nous aide.</p></div></div>
        <button type="button" onClick={() => onView("aide")}>Faire un retour →</button>
      </section>}

      {permissions.viewDailyBalance && <section className="stats-row">
        {showSensitiveFinance && <article>
          <span className="stat-icon blue">▣</span>
          <div>
            <small>Prix de vente total</small>
            <strong>{money(salesTotal, currency)}</strong>
            <p>Chiffre d&rsquo;affaires du jour</p>
          </div>
        </article>}
        {showSensitiveFinance && <article>
          <span className="stat-icon cream">↙</span>
          <div><small>Prix d&rsquo;achat total</small><strong>{money(purchaseCost, currency)}</strong><p>Coût des produits vendus</p></div>
        </article>}
        {showSensitiveFinance && <article className="finance-highlight">
          <span className="stat-icon mint">↗</span>
          <div><small>Bénéfice brut</small><strong>{money(grossProfit, currency)}</strong><p>Marge brute : {grossMarginRate} %</p></div>
        </article>}
        <article>
          <span className="stat-icon cream">↙</span>
          <div>
            <small>Dépenses</small>
            <strong>{money(expensesTotal, currency)}</strong>
          </div>
        </article>
        <article>
          <span className="stat-icon blue">▣</span>
          <div>
            <small>Ventes</small>
            <strong>{salesCount}</strong>
            <p>
              Panier moyen : {money(avgBasket, currency)}
            </p>
          </div>
        </article>
        {showSensitiveFinance && <article className="finance-result">
          <span className="stat-icon mint">=</span>
          <div><small>Résultat estimé</small><strong>{money(profit, currency)}</strong><p>Bénéfice brut − dépenses, hors achats de marchandises</p></div>
        </article>}
      </section>}

      <section className="panel stock-alerts">
        <div className="section-title">
          <div>
            <p className="eyebrow">À SURVEILLER</p>
            <h2>Stock bientôt épuisé</h2>
          </div>
          <button className="text-button" onClick={() => onView("stock")}>
            Voir le stock →
          </button>
        </div>
        <div className="alert-list">
          {low.map((p) => (
            <article key={p.id}>
              <ProductVisual product={p} />
              <div>
                <b>{p.name}</b>
                <small>
                  {p.stock} {p.unit}{p.stock > 1 ? "s" : ""} restant{p.stock > 1 ? "s" : ""}
                </small>
              </div>
              <span className={p.stock <= 2 ? "danger badge" : "warning badge"}>
                {p.stock <= 2 ? "Critique" : "Faible"}
              </span>
            </article>
          ))}
          {!low.length && (
            <div className="journal-empty">Tout va bien — aucun stock critique.</div>
          )}
        </div>
      </section>
    </div>
  );
}
