"use client";

import { useState } from "react";
import type { BackupData, Expense, Receipt, View } from "./types";
import { averageBasket, calculateProfit, countSales, decrementStock, restoreSaleStock, speakSummary as speakSummaryFn, todaysExpenses, todaysSales } from "./lib/utils";
import { recordEvent } from "./lib/sync";
import { useBaaraState } from "./hooks/useBaaraState";
import { useCart } from "./hooks/useCart";
import { useToast } from "./hooks/useToast";

import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { MobileNav } from "./components/MobileNav";
import { Dashboard } from "./components/Dashboard";
import { Cashier } from "./components/Cashier";
import { Stock } from "./components/Stock";
import { Expenses } from "./components/Expenses";
import { Credits } from "./components/Credits";
import { Journal } from "./components/Journal";
import { PilotTools } from "./components/PilotTools";
import { HelpCenter } from "./components/HelpCenter";
import { PilotDashboard } from "./components/PilotDashboard";
import { Ecosystem } from "./components/Ecosystem";
import { Languages } from "./components/Languages";
import { ReceiptModal } from "./components/ReceiptModal";
import { Onboarding } from "./components/Onboarding";
import { Toast } from "./components/Toast";
import { ErrorBoundary } from "./components/ErrorBoundary";

export default function Home() {
  const [view, setView] = useState<View>("accueil");
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const state = useBaaraState();
  const { notice, show: showToast } = useToast();
  const cart = useCart(state.products, state.identityKey);
  const recordAppEvent = (
    type: Parameters<typeof recordEvent>[0],
    label: string,
    amount: number,
    metadata: object = {}
  ) => recordEvent(type, label, amount, metadata, state.identityKey);

  const titles: Record<View, string> = {
    accueil: `Bonjour${state.shop ? ` · ${state.shop.name}` : ""}`,
    caisse: "Nouvelle vente",
    stock: "Mon stock",
    depenses: "Mes dépenses",
    credit: "Crédits clients",
    journal: "Journal des preuves",
    outils: "Clôture et sauvegarde",
    aide: "Aide et confiance",
    pilotage: "Pilotage du lancement",
    ecosysteme: "Tout l'écosystème Baara",
    langues: "Baara Langues",
  };
  const title = titles[view];

  // Computed dashboard data — REAL calculations
  const todaySales = todaysSales(state.sales).filter((sale) => !sale.cancelled);
  const todayExpenses = todaysExpenses(state.expenses);
  const salesTotal = todaySales.reduce((sum, s) => sum + s.total, 0);
  const expensesTotal = todayExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const profit = calculateProfit(todaySales, todayExpenses);
  const salesCount = countSales(todaySales);
  const avgBasket = averageBasket(todaySales);
  const lowStock = state.products.filter((p) => p.stock <= p.min);

  const onCheckout = (method: string) => {
    const decrement = cart.getStockDecrement();
    const r = cart.checkout(method);
    if (r) {
      // Decrement stock after checkout
      state.updateProducts((list) => decrementStock(list, decrement));
      state.updateSales((list) => [r, ...list]);
      setReceipt(r);
      showToast("Vente enregistrée");
    }
  };

  const cancelSale = (sale: Receipt) => {
    if (sale.cancelled) return;
    state.updateSales((list) =>
      list.map((item) =>
        item.id === sale.id ? { ...item, cancelled: true } : item
      )
    );
    state.updateProducts((list) => restoreSaleStock(list, sale));
    recordAppEvent("cancellation", `Annulation ${sale.id}`, -sale.total, {
      saleId: sale.id,
    });
    showToast("Vente annulée et stock rétabli");
  };

  const restoreBackup = (data: BackupData) => {
    if (!data.shop || !Array.isArray(data.products) || !Array.isArray(data.sales))
      throw new Error("Sauvegarde invalide");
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

  const closeDay = () => {
    recordAppEvent("closure", "Clôture de journée", salesTotal, {
      expenses: expensesTotal,
      profit,
    });
    showToast("Journée clôturée · preuve créée");
  };

  const handleSpeak = () => {
    speakSummaryFn(salesTotal, expensesTotal, profit, state.shop?.currency);
    showToast("Résumé vocal lancé");
  };

  const handleAddExpense = (item: Omit<Expense, "id" | "createdAt">) => {
    state.updateExpenses((list) => [
      { ...item, id: Date.now(), createdAt: new Date().toISOString() },
      ...list,
    ]);
    recordAppEvent("expense", item.label, item.amount, { category: item.category });
    showToast("Dépense enregistrée");
  };

  if (!state.syncReady)
    return (
      <main className="onboarding-shell">
        <div className="onboarding-card">
          <span className="brand-mark">B</span>
          <h1>Préparation de votre espace Baara…</h1>
        </div>
      </main>
    );

  if (!state.shop)
    return <Onboarding identity={state.identity} onComplete={state.updateShop} />;

  return (
    <ErrorBoundary>
      <main className="app-shell">
        <Sidebar
          view={view}
          setView={setView}
          shop={state.shop}
          identityKey={state.identityKey}
        />

        <section className="workspace">
          <Topbar
            title={title}
            identity={state.identity}
            syncState={state.syncState}
            online={state.online}
            lowStockCount={lowStock.length}
          />

          {view === "accueil" && (
            <Dashboard
              salesTotal={salesTotal}
              expensesTotal={expensesTotal}
              profit={profit}
              salesCount={salesCount}
              avgBasket={avgBasket}
              low={lowStock}
              onView={setView}
              onSpeak={handleSpeak}
              currency={state.shop.currency}
            />
          )}
          {view === "caisse" && (
            <Cashier
              products={state.products}
              cart={cart.cart}
              total={cart.total}
              onAdd={(id) => {
                const name = cart.addToCart(id);
                if (name) showToast(`${name} ajouté`);
                return name;
              }}
              onChange={cart.updateQuantity}
              onCheckout={onCheckout}
              currency={state.shop.currency}
            />
          )}
          {view === "stock" && (
            <Stock products={state.products} setProducts={state.updateProducts} currency={state.shop.currency} />
          )}
          {view === "depenses" && (
            <Expenses
              items={todayExpenses}
              setItems={state.updateExpenses}
              onAdd={handleAddExpense}
              onEvent={recordAppEvent}
              currency={state.shop.currency}
            />
          )}
          {view === "credit" && (
            <Credits
              items={state.credits}
              setItems={state.updateCredits}
              onEvent={recordAppEvent}
              currency={state.shop.currency}
            />
          )}
          {view === "journal" && <Journal currency={state.shop.currency} />}
          {view === "outils" && (
            <PilotTools
              shop={state.shop}
              products={state.products}
              expenses={state.expenses}
              sales={state.sales}
              dailyExpenses={todayExpenses}
              dailySales={todaySales}
              credits={state.credits}
              onRestore={restoreBackup}
              onCancel={cancelSale}
              onCloseDay={closeDay}
              currency={state.shop.currency}
            />
          )}
          {view === "aide" && <HelpCenter />}
          {view === "pilotage" && <PilotDashboard />}
          {view === "ecosysteme" && <Ecosystem onOpen={setView} />}
          {view === "langues" && <Languages />}
        </section>

        <MobileNav view={view} setView={setView} />

        {receipt && (
          <ReceiptModal
            receipt={receipt}
            shop={state.shop}
            onClose={() => setReceipt(null)}
          />
        )}

        <Toast message={notice} />
      </main>
    </ErrorBoundary>
  );
}
