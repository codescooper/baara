"use client";

import { closeSaleCredits } from "../lib/credit-ledger";
import { useCallback, useEffect, useState } from "react";
import type { BackupData, Expense, Receipt, View } from "../types";
import { calculateProfit, decrementStock, restoreSaleStock, speakSummary as speakSummaryFn, todaysExpenses, todaysRepayments, todaysSales } from "../lib/utils";
import { publishReceipt, recordEvent, shopIdFromScope } from "../lib/sync";
import { loadRestoreCheckpoint, saveRestoreCheckpoint } from "../lib/restore";
import { useBaaraState } from "../hooks/useBaaraState";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useGuidedOnboarding } from "../hooks/useGuidedOnboarding";

import { SectionTabs, Sidebar } from "./Sidebar";
import { ShopSwitcher } from "./ShopSwitcher";
import { ShopActivity } from "./ShopActivity";
import { Topbar } from "./Topbar";
import { MobileNav } from "./MobileNav";
import dynamic from "next/dynamic";

// The workshop (QR code, parts catalogue) is loaded only when its section is opened.
const Workshop = dynamic(() => import("../atelier/workshop"), { ssr: false, loading: () => <p role="status">Chargement de l’atelier…</p> });
import { Dashboard } from "./Dashboard";
import { PeriodOverview } from "./PeriodOverview";
import { ShopSetupChecklist } from "./ShopSetupChecklist";
import { menuSections, sectionOf } from "../lib/navigation";
import { Cashier } from "./Cashier";
import { Stock } from "./Stock";
import { Expenses } from "./Expenses";
import { Credits } from "./Credits";
import { Journal } from "./Journal";
import { PilotTools } from "./PilotTools";
import { HelpCenter } from "./HelpCenter";

import { Ecosystem } from "./Ecosystem";
import { Languages } from "./Languages";
import { ReceiptModal } from "./ReceiptModal";
import { Onboarding } from "./Onboarding";
import Link from "next/link";
import { isElectronicsWorkshop } from "../lib/establishment-models";
import { Toast } from "./Toast";
import SyncConflictBanner from "./SyncConflictBanner";
import { ErrorBoundary } from "./ErrorBoundary";
import { QrLabels } from "./QrLabels";
import { ShareCenter } from "./ShareCenter";
import { TeamManagement } from "./TeamManagement";
import { FeatureGuide } from "./FeatureGuide";
import { CORE_GUIDE_VIEWS } from "../lib/feature-guides";

export default function BaaraApp({ initialView = "accueil", helpCategory }: { initialView?: View; helpCategory?: string }) {
  const [view, setView] = useState<View>(initialView);
  // The workshop keeps its address (/boutique?view=atelier): a reload or a shared link reopens it.
  useEffect(() => {
    const url = new URL(window.location.href);
    const inWorkshop = url.searchParams.get("view") === "atelier";
    if (view === "atelier" && !inWorkshop) url.searchParams.set("view", "atelier");
    else if (view !== "atelier" && inWorkshop) url.searchParams.delete("view");
    else return;
    window.history.replaceState(window.history.state, "", url);
  }, [view]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  // Deposit slip scanned at the checkout: the workshop opens on its file.
  const [repairFocus, setRepairFocus] = useState<string | undefined>();
  const clearRepairFocus = useCallback(() => setRepairFocus(undefined), []);
  // What the home page asked the workshop to show: a status, or a new deposit.
  const [workshopIntent, setWorkshopIntent] = useState<{ filter?: string; deposit?: boolean }>({});
  const openWorkshop = (intent: { filter?: string; deposit?: boolean }) => { setWorkshopIntent(intent); setView("atelier"); };
  const navigate = (next: View) => { setWorkshopIntent({}); setView(next); };

  const state = useBaaraState();
  const guidedOnboarding = useGuidedOnboarding(state.identityKey, view, Boolean(state.shop));
  const { notice, show: showToast } = useToast();
  const cart = useCart(state.products, state.identityKey);
  const recordAppEvent = (
    type: Parameters<typeof recordEvent>[0],
    label: string,
    amount: number,
    metadata: object = {}
  ) => recordEvent(type, label, amount, metadata, state.identityKey);

  const titles: Record<View, string> = {
    bilan: "Bilan de la boutique",
    reglages: "Ma boutique",
    accueil: `Bonjour${state.shop ? ` · ${state.shop.name}` : ""}`,
    caisse: "Nouvelle vente",
    atelier: "Atelier",
    stock: "Mon stock",
    qr: "Étiquettes QR",
    partage: "Partage",
    depenses: "Dépenses",
    credit: "Crédits clients",
    journal: "Journal",
    outils: "Clôture et ventes",
    equipe: "Mon équipe",
    aide: "Aide et confiance",
    pilotage: "Pilotage du lancement",
    ecosysteme: "Tout l'écosystème Barafor",
    langues: "Barafor Langues",
  };
  const title = titles[view];

  // Computed dashboard data — REAL calculations
  const todaySales = todaysSales(state.sales).filter((sale) => !sale.cancelled);
  const todayExpenses = todaysExpenses(state.expenses);
  const salesTotal = todaySales.reduce((sum, s) => sum + s.total, 0);
  const expensesTotal = todayExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const profit = calculateProfit(todaySales, todayExpenses);
  const guideViews = [...CORE_GUIDE_VIEWS, ...(state.isAdmin ? ["pilotage" as View] : []), "ecosysteme" as View, "langues" as View].filter((guideView) => {
    if (guideView === "caisse") return state.permissions.sell;
    if (guideView === "stock") return state.permissions.viewStock;
    if (guideView === "qr") return state.permissions.manageQr;
    if (guideView === "depenses") return state.permissions.manageExpenses;
    if (guideView === "credit") return state.permissions.manageCredits;
    if (guideView === "equipe") return state.permissions.manageTeam;
    if (guideView === "journal") return state.permissions.viewDailyBalance;
    if (guideView === "outils") return state.permissions.closeDay;
    if (guideView === "partage") return state.permissions.manageShare;
    return true;
  });
  const openGuide = (guideView: View) => { setView(guideView); guidedOnboarding.openGuide(guideView); };

  const onCheckout = (method: string, credit?: { customer: string; phone: string }) => {
    if (credit && !state.permissions.manageCredits) return;
    const decrement = cart.getStockDecrement();
    const r = cart.checkout(method);
    if (r) {
      if (credit) {
        // A sale on credit is a real sale (stock out, revenue) and a debt to collect.
        state.updateCredits((list) => [{ id: Date.now(), customer: credit.customer, phone: credit.phone, amount: r.total, paid: 0, payments: [], due: "", reason: `Vente ${r.id}`, saleId: r.id }, ...list]);
        recordAppEvent("credit", `Crédit accordé à ${credit.customer}`, r.total, { saleId: r.id });
      }
      // Decrement stock after checkout
      state.updateProducts((list) => decrementStock(list, decrement));
      state.updateSales((list) => [r, ...list]);
      setReceipt(r);
      void publishReceipt(r, state.shop!, state.identityKey).catch(() => undefined);
      showToast("Vente enregistrée");
    }
  };

  const cancelSale = (sale: Receipt) => {
    if (sale.cancelled) return;
    const amount = `${sale.total.toLocaleString("fr-FR")} ${state.shop?.currency || "FCFA"}`;
    if (!window.confirm(`Annuler la vente ${sale.id} de ${amount} ? Le stock sera remis et l’annulation restera au journal. Cette action ne peut pas être défaite.`)) return;
    state.updateSales((list) =>
      list.map((item) =>
        item.id === sale.id ? { ...item, cancelled: true } : item
      )
    );
    state.updateProducts((list) => restoreSaleStock(list, sale));
    // A sale on credit leaves no debt behind once cancelled (AUDIT P1-3).
    const { refunds } = closeSaleCredits(state.credits, sale.id);
    state.updateCredits((list) => closeSaleCredits(list, sale.id).credits);
    recordAppEvent("cancellation", `Annulation ${sale.id}`, -sale.total, {
      saleId: sale.id,
    });
    showToast(refunds.length
      ? `Vente annulée, stock rétabli et crédit fermé. Déjà versé à rembourser : ${refunds.map((r) => `${r.customer} ${r.paid.toLocaleString("fr-FR")} ${state.shop?.currency || "FCFA"}`).join(", ")}`
      : "Vente annulée et stock rétabli");
  };

  const restoreBackup = (data: BackupData) => {
    if (!data.shop || !Array.isArray(data.products) || !Array.isArray(data.sales))
      throw new Error("Sauvegarde invalide");
    if (!state.permissions.backupRestore || state.conflict) throw new Error('Restauration indisponible : vérifiez vos droits et résolvez le conflit.');
    saveRestoreCheckpoint(state.identityKey, { shop: state.shop, products: state.products, expenses: state.expenses, sales: state.sales, credits: state.credits });
    state.updateShop(data.shop);
    state.updateProducts(data.products);
    state.updateExpenses(data.expenses || []);
    state.updateSales(data.sales);
    state.updateCredits(data.credits || []);
    recordAppEvent("restore", "Restauration d’une sauvegarde", 0, {
      items: data.products.length,
    });
    showToast("Sauvegarde restaurée");
  };

  const undoRestore = () => {
    if (!state.permissions.backupRestore || state.conflict) throw new Error('Retour arrière indisponible.');
    const previous = loadRestoreCheckpoint(state.identityKey);
    if (!previous?.shop) throw new Error('Aucune copie avant restauration disponible pour ce compte.');
    if (!window.confirm('Revenir aux données conservées avant la dernière restauration ? L’état actuel sera conservé à son tour.')) return;
    restoreBackup({ format: 'baara-backup', version: 1, exportedAt: new Date().toISOString(), ...previous, shop: previous.shop });
    showToast('État précédent récupéré ; synchronisation en cours.');
  };

  const closeDay = () => {
    const byMethod = (method: string) => todaySales.filter((sale) => sale.method === method).reduce((sum, sale) => sum + sale.total, 0);
    const cash = byMethod("Espèces");
    recordAppEvent("closure", "Clôture de journée", salesTotal, {
      expenses: expensesTotal,
      cash,
      mobile: byMethod("Mobile money"),
      credit: byMethod("Crédit"),
      repaid: todaysRepayments(state.credits),
      // Staff see products without purchase cost: their profit figure would be wrong.
      ...(state.permissions.viewSensitiveFinance ? { profit } : {}),
    });
    showToast("Journée clôturée · preuve créée");
  };

  const handleSpeak = () => {
    speakSummaryFn(salesTotal, expensesTotal, state.permissions.viewSensitiveFinance ? profit : salesTotal - expensesTotal, state.shop?.currency);
    showToast("Résumé vocal lancé");
  };

  const handleAddExpense = (item: Omit<Expense, "id" | "createdAt">) => {
    const createdAt = new Date().toISOString();
    const expenseId = Date.parse(createdAt);
    state.updateExpenses((list) => [
      { ...item, id: expenseId, createdAt },
      ...list,
    ]);
    recordAppEvent("expense", item.label, item.amount, { category: item.category, expenseId });
    showToast("Dépense enregistrée");
  };

  if (!state.syncReady)
    return (
      <main className="onboarding-shell">
        <div className="onboarding-card">
          <span className="brand-mark">B</span>
          <h1>Préparation de votre espace Barafor…</h1>
        </div>
      </main>
    );

  if (state.conflict) return <main className="onboarding-shell"><SyncConflictBanner syncState={state.syncState} savedAt={state.conflict.savedAt} conflict={state.conflict} error={state.syncError} onResolve={state.resolveSyncConflict} /></main>;

  if (!state.shop)
    return <Onboarding identity={state.identity} onComplete={state.updateShop} />;

  const owner = state.role === "owner";
  const workshop = (state.role === "owner" || state.permissions.manageRepairs) && isElectronicsWorkshop(state.shop.activity);

  const sections = menuSections(state.permissions, { workshop, owner });
  const salesVersion = `${state.syncState === "synced"}:${state.sales.length}:${state.sales.filter((sale) => sale.cancelled).length}:${state.expenses.length}`;

  return (
    <ErrorBoundary>
      <main className="app-shell">
        <Sidebar view={view} setView={navigate} shop={state.shop} sections={sections} />

        <section className="workspace">
          <Topbar
            title={title}
            showDate={view === "accueil"}
            identity={state.identity}
            syncState={state.syncState}
            online={state.online}
            authProvider={state.authProvider}
            isAdmin={state.isAdmin}
            onOpenPilotage={() => setView("pilotage")}
            role={state.role}
            canManageSubscription={state.permissions.manageSubscription}
            onOpenSettings={() => navigate("reglages")}
          />
          <SectionTabs section={sectionOf(sections, view)} view={view} setView={navigate} />

          {state.syncError && <p role="alert" className="sync-alert">{state.syncError}</p>}
          {state.syncNotice && <p role="status" className="sync-alert sync-notice">{state.syncNotice} <button type="button" className="outline-button" onClick={state.dismissSyncNotice}>J’ai compris</button></p>}
          {view === "atelier" && (workshop
            ? <section className="bej bej-embedded" aria-label="Atelier de réparation">
                <Workshop shopName={state.shop.name} currency={state.shop.currency} key={JSON.stringify(workshopIntent)} initialFilter={workshopIntent.filter} startDeposit={workshopIntent.deposit} focusToken={repairFocus} onFocused={clearRepairFocus} />
              </section>
            : <p role="alert">L’atelier est réservé aux magasins « Vente et réparation électronique », pour le propriétaire et les membres autorisés « Réparation / SAV ».</p>)}
          {view === "accueil" && (
            <Dashboard
              sales={state.sales}
              expenses={state.expenses}
              credits={state.credits}
              products={state.products}
              currency={state.shop.currency}
              permissions={state.permissions}
              workshop={workshop}
              online={state.online}
              synced={state.syncState === "synced"}
              onView={navigate}
              onWorkshop={openWorkshop}
              onSpeak={handleSpeak}
            />
          )}
          {view === "bilan" && owner && <PeriodOverview currency={state.shop.currency} online={state.online} version={salesVersion} />}
          {view === "caisse" && state.permissions.sell && (
            <Cashier
              products={state.products}
              cart={cart.cart}
              salePrices={cart.salePrices}
              total={cart.total}
              onAdd={(id) => {
                const name = cart.addToCart(id);
                if (name) showToast(`${name} ajouté`);
                return name;
              }}
              onChange={cart.updateQuantity}
              onPriceChange={cart.updatePrice}
              onCheckout={onCheckout}
              currency={state.shop.currency}
              showHelp={!state.sales.length}
              canSellOnCredit={state.permissions.manageCredits}
              onOpenRepair={workshop ? (token) => { setRepairFocus(token); setView("atelier"); } : undefined}
            />
          )}
          {view === "stock" && state.permissions.viewStock && (
            <Stock products={state.products} setProducts={state.updateProducts} currency={state.shop.currency} onOpenQr={() => setView("qr")} showCost={state.permissions.viewSensitiveFinance} canAdjustStock={state.permissions.adjustStock} canManageCatalog={state.permissions.manageCatalog} canManageQr={state.permissions.manageQr} stockAdjustmentLimit={state.role === "cashier" ? 10 : null} onStockAdjusted={(details) => {
              recordAppEvent("stock", `Correction stock · ${details.productName} (${details.before} → ${details.after}) : ${details.reason}`.slice(0, 160), 0, details);
              showToast(`Stock corrigé · ${details.delta > 0 ? "+" : ""}${details.delta}`);
            }} />
          )}
          {view === "qr" && state.permissions.manageQr && <QrLabels products={state.products} shop={state.shop} onPrint={(format, count) => recordAppEvent("qr_print", `Impression de ${count} QR · ${format === "a4" ? "A4" : "rouleau"}`, 0, { format, count })} />}
          {view === "partage" && state.permissions.manageShare && <ShareCenter />}
          {state.expenseDraftNotice && view !== "depenses" && state.permissions.manageExpenses && <p role="status">Des dépenses passées ont été mises en brouillon sans bloquer les autres opérations. <button type="button" onClick={()=>setView("depenses")}>Voir dans Dépenses</button></p>}
          {view === "depenses" && state.permissions.manageExpenses && (
            <Expenses
              items={todayExpenses}
              scope={state.identityKey}
              setItems={state.updateExpenses}
              onAdd={handleAddExpense}
              onEvent={recordAppEvent}
              currency={state.shop.currency}
            />
          )}
          {view === "credit" && state.permissions.manageCredits && (
            <Credits
              items={state.credits}
              setItems={state.updateCredits}
              onEvent={recordAppEvent}
              currency={state.shop.currency}
            />
          )}
          {view === "journal" && state.permissions.viewDailyBalance && <Journal currency={state.shop.currency} showSensitiveFinance={state.permissions.viewSensitiveFinance} />}
          {view === "outils" && state.permissions.closeDay && (
            <PilotTools
              exportLegacyArchive={state.exportLegacyArchive}
              shop={state.shop}
              products={state.products}
              expenses={state.expenses}
              sales={state.sales}
              dailyExpenses={todayExpenses}
              dailySales={todaySales}
              credits={state.credits}
              onRestore={restoreBackup}
              onUndoRestore={undoRestore}
              onCancel={cancelSale}
              onCloseDay={closeDay}
              currency={state.shop.currency}
              canBackupRestore={state.permissions.backupRestore}
              canCancelSales={state.permissions.cancelSales}
            />
          )}
          {view === "aide" && <>
            <HelpCenter initialCategory={helpCategory} guideViews={guideViews} onOpenGuide={openGuide} />
            {state.permissions.manageCatalog && <ShopSetupChecklist productCount={state.products.length} saleCount={state.sales.length} expenseCount={state.expenses.length} creditCount={state.credits.length} seenGuides={guidedOnboarding.seen} permissions={state.permissions} onStart={openGuide} />}
          </>}
          {view === "equipe" && state.permissions.manageTeam && <TeamManagement ownerName={state.identity} />}
          {view === "reglages" && state.role === "owner" && <><ShopSwitcher online={state.online} products={state.products} /><ShopActivity shop={state.shop} onChange={state.updateShop} />
            <nav className="settings-links" aria-label="Réglages de la boutique">
              <a href="/abonnement"><b>Abonnement</b><small>Activer ou renouveler la boutique</small></a>
              <Link href="/clients-boutique"><b>Clients de la boutique</b><small>Fiches clients et comptes</small></Link>
              <Link href="/assistant"><b>Assistant IA</b><small>Relier Claude ou ChatGPT à la boutique</small></Link>
              <Link href="/support-boutique"><b>Assistance</b><small>Autoriser une correction par BARAFOR</small></Link>
            </nav>
          </>}
          {view === "pilotage" && <section className="panel"><h2>Administration Barrafort</h2><Link href="/administration">Ouvrir le portail Administration</Link></section>}
          {view === "ecosysteme" && <Ecosystem onOpen={setView} />}
          {view === "langues" && <Languages />}
        </section>

        <MobileNav view={view} setView={navigate} sections={sections} />

        {receipt && (
          <ReceiptModal
            receipt={receipt}
            shop={state.shop}
            onIssueClaim={async()=>{
              // The server only vouches for a sale it has received: right after checkout the
              // synchronisation may still be sending it, so wait for it a little.
              let published=false;
              for(let attempt=0;attempt<10&&!published;attempt++){
                if(attempt)await new Promise((done)=>setTimeout(done,1500));
                published=await publishReceipt(receipt,state.shop!,state.identityKey);
              }
              if(!published)throw new Error("La vente n’est pas encore arrivée sur le serveur. Vérifiez la connexion puis réessayez.");
              const response=await fetch("/api/shop-customers",{method:"POST",cache:"no-store",headers:{"content-type":"application/json","x-barafor-shop":shopIdFromScope(state.identityKey)},body:JSON.stringify({action:"issue",receipt:receipt.qrToken})});
              const data=await response.json();
              if(!response.ok||typeof data.proof!=="string")throw new Error(data.error||"Code non disponible.");
              return data.proof;
            }}
            onClose={() => setReceipt(null)}
          />
        )}

        {guidedOnboarding.activeGuide && <FeatureGuide key={guidedOnboarding.activeGuide} view={guidedOnboarding.activeGuide} onComplete={guidedOnboarding.completeGuide} onClose={guidedOnboarding.closeGuide} />}

        <Toast message={notice} />
      </main>
    </ErrorBoundary>
  );
}
