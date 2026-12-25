import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { buildReport, daysBetween, isDay, previousPeriod, REPORT_MAX_DAYS } from "../../lib/period-report";
import { approvedPastExpenses } from "../../lib/past-expenses";
import { salesBetween } from "../../lib/sales-archive";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { dayBounds, dayIn, shopTimeZone } from "../../lib/shop-time";
import type { Expense, Receipt, Shop } from "../../types";

// The owner's report over any period, and the period before it to show the evolution. Read
// from the full sales history: the shop copy on the phone only holds the last month.
// Reserved to the owner: the rest of the team works day by day.
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.viewSensitiveFinance) return Response.json({ error: "Le bilan sur une période est réservé au propriétaire." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const first = params.get("debut"), last = params.get("fin");
  if (!isDay(first) || !isDay(last) || first > last) return Response.json({ error: "Choisissez une date de début et une date de fin." }, { status: 400 });
  if (daysBetween(first, last) > REPORT_MAX_DAYS) return Response.json({ error: "Choisissez une période d’un an au plus." }, { status: 400 });
  const row = await env.DB.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?").bind(access.ownerId).first<{ payload: string }>();
  const copy = (row ? JSON.parse(row.payload) : {}) as { shop?: Shop; expenses?: Expense[] };
  const timeZone = shopTimeZone(copy.shop);
  const report = async (from: string, to: string) => buildReport({
    sales: await salesBetween<Receipt>(access.ownerId, dayBounds(from, timeZone).start, dayBounds(to, timeZone).end),
    expenses: [...(copy.expenses || []), ...await approvedPastExpenses(access.ownerId, from, to, copy.shop?.currency || "FCFA")], first: from, last: to, dayOf: (date) => dayIn(date, timeZone),
  });
  const before = previousPeriod(first, last);
  const { count, total, expensesTotal, result } = await report(before.first, before.last);
  return Response.json({ report: await report(first, last), previous: { ...before, count, total, expensesTotal, result } }, { headers: { "Cache-Control": "private, no-store" } });
}
