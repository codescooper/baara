"use client";

import { useEffect, useMemo, useState } from "react";
import type { Credit, Expense, Product, Receipt, ShopPermissions, View } from "../types";
import { usePeriodReport } from "../hooks/usePeriodReport";
import { buildReport, changePercent, evolution, monthStart, shiftDay, type PeriodReport } from "../lib/period-report";
import { SALES_WINDOW_MAX } from "../lib/sales-window";
import { localDateKey, money } from "../lib/utils";
import type { Repair } from "../lib/bej-repairs";
import { EvolutionChart, Trend } from "./EvolutionChart";
import { Icon, type IconName } from "./Icon";

type Props = {
  sales: Receipt[];
  expenses: Expense[];
  credits: Credit[];
  products: Product[];
  currency: string;
  permissions: ShopPermissions;
  workshop: boolean;
  online: boolean;
  /** True once what is on this device has reached the server. */
  synced: boolean;
  onView: (v: View) => void;
  onWorkshop: (intent: { filter?: string; deposit?: boolean }) => void;
  onSpeak: () => void;
};

export function Dashboard({ sales, expenses, credits, products, currency, permissions, workshop, online, synced, onView, onWorkshop, onSpeak }: Props) {
  const owner = permissions.viewSensitiveFinance;
  const today = localDateKey();
  const month = monthStart(today);
  const local = useMemo(() => {
    const period = (first: string, last: string) => buildReport({ sales, expenses, first, last, dayOf: localDateKey });
    return { day: period(today, today), yesterday: period(shiftDay(today, -1), shiftDay(today, -1)), month: period(month, today) };
  }, [sales, expenses, today, month]);
  // The month is counted on the device first (it works offline and follows each sale), then
  // from the full history once everything is sent. A very busy shop keeps only its latest
  // sales on the device: the history is then the only full count.
  const version = `${synced}:${sales.length}:${local.month.cancelled}:${local.month.total}:${local.month.expensesTotal}`;
  const { answer } = usePeriodReport(month, today, version, owner && online && synced);
  const monthReport = answer?.report ?? local.month;
  const monthPartial = !answer && sales.length >= SALES_WINDOW_MAX;
  const repairs = useRepairs(workshop && online);
  const due = credits.filter((credit) => !credit.cancelled && credit.paid < credit.amount);
  const low = products.filter((product) => product.stock <= product.min);
  const nextStep = !products.length && permissions.manageCatalog ? "stock" : !sales.length && products.length > 0 && permissions.sell ? "caisse" : null;
  const ready = repairs.filter((repair) => repair.status === "pret").length;
  const quotes = repairs.filter((repair) => repair.status === "devis").length;
  const tasks: Array<{ key: string; icon: IconName; label: string; detail: string; open: () => void }> = [
    ...(ready ? [{ key: "pret", icon: "wrench" as const, label: `${ready} appareil${ready > 1 ? "s" : ""} prêt${ready > 1 ? "s" : ""} au retrait`, detail: "Prévenir le client et encaisser", open: () => onWorkshop({ filter: "pret" }) }] : []),
    ...(quotes ? [{ key: "devis", icon: "clock" as const, label: `${quotes} devis en attente`, detail: "Réponse du client à obtenir", open: () => onWorkshop({ filter: "devis" }) }] : []),
    ...(low.length && permissions.viewStock ? [{ key: "stock", icon: "box" as const, label: `${low.length} produit${low.length > 1 ? "s" : ""} à réapprovisionner`, detail: low.slice(0, 3).map((product) => `${product.name} (${product.stock})`).join(", "), open: () => onView("stock") }] : []),
    ...(due.length && permissions.manageCredits ? [{ key: "credit", icon: "wallet" as const, label: `${money(due.reduce((sum, credit) => sum + credit.amount - credit.paid, 0), currency)} à récupérer`, detail: `${due.length} crédit${due.length > 1 ? "s" : ""} client non soldé${due.length > 1 ? "s" : ""}`, open: () => onView("credit") }] : []),
  ];

  return (
    <div className="home">
      {nextStep && <section className="getting-started" aria-labelledby="getting-started-title">
        <div><p className="eyebrow">POUR COMMENCER</p><h2 id="getting-started-title">{nextStep === "stock" ? "1. Ajoutez votre premier produit" : "2. Enregistrez votre première vente"}</h2><p>{nextStep === "stock" ? "Indiquez son nom, son prix et la quantité disponible." : "Touchez les produits vendus, puis confirmez le paiement."}</p></div>
        <button type="button" onClick={() => onView(nextStep)}>{nextStep === "stock" ? "Ajouter un produit" : "Faire une vente"} →</button>
      </section>}

      <div className="home-actions">
        {permissions.sell && <button type="button" className="is-main" onClick={() => onView("caisse")}><Icon name="plus" /> Nouvelle vente</button>}
        {workshop && <button type="button" onClick={() => onWorkshop({ deposit: true })}><Icon name="wrench" /> Déposer un appareil</button>}
        {permissions.manageExpenses && <button type="button" onClick={() => onView("depenses")}><Icon name="wallet" /> Noter une dépense</button>}
        {!permissions.sell && permissions.viewStock && <button type="button" onClick={() => onView("stock")}><Icon name="box" /> {permissions.manageCatalog ? "Ajouter un produit" : "Consulter le stock"}</button>}
        {permissions.viewDailyBalance && <button type="button" className="is-quiet" onClick={onSpeak} aria-label="Écouter mon résumé"><Icon name="sound" /></button>}
      </div>

      {permissions.viewDailyBalance && <div className={owner ? "home-figures" : "home-figures is-single"}>
        <Figures title="Aujourd’hui" report={local.day} currency={currency} owner={owner}
          trend={`hier ${money(local.yesterday.total, currency)}`} />
        {owner && <Figures title="Ce mois-ci" report={monthReport} currency={currency} owner
          trend={answer && answer.previous.total > 0 && <Trend percent={changePercent(answer.report.total, answer.previous.total)} versus="par rapport au mois dernier à la même date" />}
          note={monthPartial ? "Dernières ventes seulement : connectez-vous pour le cumul complet." : undefined}
          action={<button type="button" className="text-button" onClick={() => onView("bilan")}>Voir le bilan →</button>} />}
      </div>}

      {owner && monthReport.count > 0 && <EvolutionChart title="Ventes du mois, jour par jour" buckets={evolution(monthReport)} currency={currency} />}

      <section className="panel todo" aria-labelledby="todo-title">
        <h2 id="todo-title">À traiter</h2>
        {tasks.map((task) => <button key={task.key} type="button" onClick={task.open}>
          <span className="todo-icon"><Icon name={task.icon} /></span>
          <span><b>{task.label}</b><small>{task.detail}</small></span>
          <em aria-hidden="true">→</em>
        </button>)}
        {!tasks.length && <p className="todo-empty"><Icon name="check" /> Rien à traiter pour le moment.</p>}
      </section>
    </div>
  );
}

function Figures({ title, report, currency, owner, trend, note, action }: { title: string; report: PeriodReport; currency: string; owner: boolean; trend?: React.ReactNode; note?: string; action?: React.ReactNode }) {
  return <section className="panel figures" aria-label={title}>
    <div className="figures-head"><h2>{title}</h2>{action}</div>
    <strong>{money(report.total, currency)}</strong>
    <p className="figures-sub">{report.count} vente{report.count > 1 ? "s" : ""}{trend && <> · {trend}</>}</p>
    <dl>
      <div><dt>Dépenses</dt><dd>{money(report.expensesTotal, currency)}</dd></div>
      {owner && <div><dt>Résultat estimé</dt><dd>{money(report.result, currency)}</dd></div>}
      {!owner && <div><dt>Panier moyen</dt><dd>{money(report.averageBasket, currency)}</dd></div>}
    </dl>
    {note && <small>{note}</small>}
  </section>;
}

/** Repairs, only to count what waits for someone; the workshop screen does the rest. */
function useRepairs(enabled: boolean) {
  const [repairs, setRepairs] = useState<Repair[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetch("/api/bej-reparations", { cache: "no-store" }).then((response) => response.ok ? response.json() : null)
      .then((data: { repairs?: Repair[] } | null) => { if (live && data?.repairs) setRepairs(data.repairs); }).catch(() => undefined);
    return () => { live = false; };
  }, [enabled]);
  return enabled ? repairs : [];
}
