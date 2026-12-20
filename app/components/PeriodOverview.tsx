"use client";

import { useState } from "react";
import { usePeriodReport } from "../hooks/usePeriodReport";
import { changePercent, daysBetween, evolution, isDay, monthStart, REPORT_MAX_DAYS, shiftDay } from "../lib/period-report";
import { localDateKey, money } from "../lib/utils";
import { EvolutionChart, Trend } from "./EvolutionChart";

type Choice = "7" | "month" | "last-month" | "90" | "year" | "custom";
const CHOICES: Array<[Choice, string]> = [["7", "7 jours"], ["month", "Ce mois-ci"], ["last-month", "Mois dernier"], ["90", "3 mois"], ["year", "Cette année"], ["custom", "Autres dates"]];

function boundsOf(choice: Choice, today: string) {
  if (choice === "7") return { first: shiftDay(today, -6), last: today };
  if (choice === "90") return { first: shiftDay(today, -89), last: today };
  if (choice === "year") return { first: `${today.slice(0, 4)}-01-01`, last: today };
  if (choice === "last-month") { const last = shiftDay(monthStart(today), -1); return { first: monthStart(last), last }; }
  return { first: monthStart(today), last: today };
}
const dayLabel = (day: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));

/** The owner's space to read the shop over any period, up to a year. */
export function PeriodOverview({ currency, online, version }: { currency: string; online: boolean; version: string }) {
  const today = localDateKey();
  const [choice, setChoice] = useState<Choice>("month");
  const [from, setFrom] = useState(() => monthStart(today));
  const [to, setTo] = useState(today);
  const { first, last } = choice === "custom" ? { first: from, last: to } : boundsOf(choice, today);
  const invalid = !isDay(first) || !isDay(last) || first > last ? "Choisissez une date de début avant la date de fin." : daysBetween(first, last) > REPORT_MAX_DAYS ? "Choisissez une période d’un an au plus." : "";
  const { answer, error, loading } = usePeriodReport(first, last, version, online && !invalid);
  const report = answer?.report, previous = answer?.previous;
  const versus = previous && (previous.first === previous.last ? `par rapport au ${dayLabel(previous.first)}` : `par rapport à la période du ${dayLabel(previous.first)} au ${dayLabel(previous.last)}`);

  return <div className="home">
    <div className="period-picker">
      <div role="group" aria-label="Période">{CHOICES.map(([key, label]) => <button key={key} type="button" aria-pressed={choice === key} onClick={() => setChoice(key)}>{label}</button>)}</div>
      {choice === "custom" && <p>
        <label>Du <input type="date" value={from} max={to || today} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>au <input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} /></label>
      </p>}
    </div>
    {invalid ? <p className="panel" role="alert">{invalid}</p>
      : !online ? <p className="panel" role="status">Le bilan lit tout l’historique de la boutique : il s’affiche dès le retour de la connexion.</p>
      : error ? <p className="panel" role="alert">{error}</p>
      : loading || !report || !previous ? <p className="panel" role="status">Calcul du bilan…</p>
      : <>
        <section className="panel kpis" aria-label={`Du ${dayLabel(first)} au ${dayLabel(last)}`}>
          <div className="kpi is-first"><span>Ventes</span><strong>{money(report.total, currency)}</strong><small><Trend percent={changePercent(report.total, previous.total)} versus={versus!} /></small></div>
          <div className="kpi"><span>Nombre de ventes</span><strong>{report.count}</strong><small>Panier moyen {money(report.averageBasket, currency)}</small></div>
          <div className="kpi"><span>Dépenses</span><strong>{money(report.expensesTotal, currency)}</strong>{report.expensesTotal > report.operating && <small>dont {money(report.expensesTotal - report.operating, currency)} d’achats de marchandises</small>}</div>
          <div className="kpi"><span>Résultat estimé</span><strong>{money(report.result, currency)}</strong><small>Bénéfice brut {money(report.gross, currency)} moins les dépenses, hors achats de marchandises</small></div>
        </section>
        <EvolutionChart title={report.days > 62 ? "Ventes par mois" : "Ventes par jour"} buckets={evolution(report)} currency={currency} />
        <div className="rankings">
          <Ranking title="Ce qui se vend le mieux" empty="Aucune vente sur cette période." rows={report.products.slice(0, 8).map((product) => ({ name: product.name, detail: `${product.qty} vendu${product.qty > 1 ? "s" : ""} · marge ${money(Math.round(product.revenue - product.cost), currency)}`, value: product.revenue }))} currency={currency} />
          <Ranking title="Où part l’argent" empty="Aucune dépense sur cette période." rows={byAmount(report.byCategory)} currency={currency} />
          <Ranking title="Comment les clients paient" empty="Aucun paiement sur cette période." rows={byAmount(report.byMethod)} currency={currency} />
        </div>
      </>}
  </div>;
}

const byAmount = (totals: Record<string, number>) => Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, detail: "" }));

function Ranking({ title, rows, empty, currency }: { title: string; rows: Array<{ name: string; detail: string; value: number }>; empty: string; currency: string }) {
  const max = rows[0]?.value || 1;
  return <section className="panel ranking" aria-label={title}>
    <h2>{title}</h2>
    {rows.length ? <ol>{rows.map((row) => <li key={row.name}>
      <div><b>{row.name}</b><span>{money(row.value, currency)}</span></div>
      <i aria-hidden="true"><span style={{ width: `${Math.max(1, (row.value / max) * 100)}%` }} /></i>
      {row.detail && <small>{row.detail}</small>}
    </li>)}</ol> : <p className="todo-empty">{empty}</p>}
  </section>;
}
