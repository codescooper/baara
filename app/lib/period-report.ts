import type { Expense, Receipt } from "../types";
import { lineTotal, operatingExpenses, roundQty } from "./utils";

// One definition of « how did the shop do over these days », shared by the Accueil, the
// Bilan screen, its route and the assistant (MCP): the same period always gives the same
// figures wherever it is read.

export const REPORT_MAX_DAYS = 366;
/** Above this, days are too many to read one by one: the evolution is shown by month. */
export const REPORT_DAILY_DAYS = 62;
export const DAY_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";

export type DayRow = { day: string; count: number; total: number; expenses: number };
export type ProductRow = { name: string; qty: number; revenue: number; cost: number };
export type PeriodReport = {
  first: string; last: string; days: number;
  count: number; total: number; averageBasket: number; cancelled: number;
  byMethod: Record<string, number>;
  products: ProductRow[];
  cost: number; gross: number;
  expensesCount: number; expensesTotal: number; operating: number; byCategory: Record<string, number>;
  /** Gross profit minus expenses, purchases of goods aside (already counted in `cost`). */
  result: number;
  byDay: DayRow[];
};

const time = (day: string) => Date.parse(`${day}T00:00:00.000Z`);
export const isDay = (value: unknown): value is string =>
  typeof value === "string" && new RegExp(DAY_PATTERN).test(value) && Number.isFinite(time(value)) && new Date(time(value)).toISOString().startsWith(value);
export const shiftDay = (day: string, by: number) => new Date(time(day) + by * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (first: string, last: string) => Math.round((time(last) - time(first)) / 86_400_000) + 1;
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

/** The period to compare with: the same days of the month before for a period that starts a
 * month (1–20 December → 1–20 November), else as many days just before. */
export function previousPeriod(first: string, last: string): { first: string; last: string } {
  if (first === monthStart(first) && last.slice(0, 7) === first.slice(0, 7)) {
    const before = monthStart(shiftDay(first, -1));
    const end = monthEnd(before);
    const sameDay = `${before.slice(0, 7)}-${last.slice(8)}`;
    return { first: before, last: last === monthEnd(last) || sameDay > end ? end : sameDay };
  }
  const days = daysBetween(first, last);
  return { first: shiftDay(first, -days), last: shiftDay(first, -1) };
}

/** Change in percent, or null when there is nothing to compare with. */
export const changePercent = (now: number, before: number) => before > 0 ? Math.round(((now - before) / before) * 100) : null;

/** `dayOf` gives the shop's calendar day of an instant: the device's clock on a phone, the
 * shop's time zone on the server. */
export function buildReport({ sales, expenses, first, last, dayOf }: {
  sales: Receipt[]; expenses: Expense[]; first: string; last: string; dayOf: (date: Date) => string;
}): PeriodReport {
  const dayIn = (iso?: string) => {
    const date = new Date(iso || "");
    if (Number.isNaN(date.getTime())) return null;
    const day = dayOf(date);
    return day >= first && day <= last ? day : null;
  };
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day, count: 0, total: 0, expenses: 0 }).get(day)!;
  const products = new Map<string, ProductRow>();
  const byMethod: Record<string, number> = {}, byCategory: Record<string, number> = {};
  let count = 0, total = 0, cancelled = 0, cost = 0;
  for (const sale of sales) {
    const day = dayIn(sale.createdAt);
    if (!day) continue;
    if (sale.cancelled) { cancelled += 1; continue; }
    count += 1; total += sale.total;
    byMethod[sale.method] = (byMethod[sale.method] || 0) + sale.total;
    const entry = row(day);
    entry.count += 1; entry.total += sale.total;
    for (const item of sale.items || []) {
      const key = item.productId === undefined ? `nom:${item.name}` : `id:${item.productId}`;
      const product = products.get(key) ?? products.set(key, { name: item.name, qty: 0, revenue: 0, cost: 0 }).get(key)!;
      const itemCost = (item.cost ?? 0) * item.qty;
      product.qty = roundQty(product.qty + item.qty);
      product.revenue += lineTotal(item.price, item.qty);
      product.cost += itemCost;
      cost += itemCost;
    }
  }
  const spent: Expense[] = [];
  for (const expense of expenses) {
    const day = dayIn(expense.createdAt);
    if (!day) continue;
    spent.push(expense);
    byCategory[expense.category || "Autre"] = (byCategory[expense.category || "Autre"] || 0) + expense.amount;
    row(day).expenses += expense.amount;
  }
  const operating = operatingExpenses(spent);
  return {
    first, last, days: daysBetween(first, last),
    count, total, averageBasket: count ? Math.round(total / count) : 0, cancelled, byMethod,
    products: [...products.values()].sort((a, b) => b.revenue - a.revenue),
    cost: Math.round(cost), gross: Math.round(total - cost),
    expensesCount: spent.length, expensesTotal: spent.reduce((sum, expense) => sum + expense.amount, 0), operating, byCategory,
    result: Math.round(total - cost - operating),
    byDay: [...rows.values()].sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export type Bucket = { key: string; label: string; total: number; count: number };
/** The evolution, empty days included: one bar per day, or per month on a long period. */
export function evolution(report: Pick<PeriodReport, "first" | "last" | "days" | "byDay">): Bucket[] {
  const monthly = report.days > REPORT_DAILY_DAYS;
  const keyOf = (day: string) => monthly ? day.slice(0, 7) : day;
  const label = (day: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...(monthly ? { month: "long", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" }) } as Intl.DateTimeFormatOptions).format(new Date(time(day)));
  const buckets = new Map<string, Bucket>();
  for (let day = report.first; day <= report.last; day = shiftDay(day, 1))
    if (!buckets.has(keyOf(day))) buckets.set(keyOf(day), { key: keyOf(day), label: label(day), total: 0, count: 0 });
  for (const entry of report.byDay) {
    const bucket = buckets.get(keyOf(entry.day));
    if (bucket) { bucket.total += entry.total; bucket.count += entry.count; }
  }
  return [...buckets.values()];
}
