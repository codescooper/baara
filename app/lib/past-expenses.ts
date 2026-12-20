import { env } from "../../server/runtime.ts";
import type { Expense } from "../types";

/** Past expenses approved after the fact. They live apart from the shop copy (they must not
 * touch today's cash) but they were spent: a report over their period has to count them. */
export async function approvedPastExpenses(ownerId: string, first: string, last: string, currency: string): Promise<Expense[]> {
  const rows = await env.DB.prepare("SELECT occurred_on, label, category, amount FROM backdated_expenses WHERE owner_id = ? AND status = 'approved' AND currency = ? AND occurred_on >= ? AND occurred_on <= ?")
    .bind(ownerId, currency, first, last).all<{ occurred_on: string; label: string; category: string; amount: number }>();
  return rows.results.map((row, index) => ({ id: -1 - index, label: row.label, category: row.category, amount: row.amount, createdAt: `${row.occurred_on}T12:00:00.000Z` }));
}
