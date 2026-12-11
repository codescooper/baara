import type { Credit, CreditPayment } from "../types";

// Customer debts (AUDIT P1-2, P1-3). Repayments are kept one by one, so two identical
// payments recorded on two phones both count; a debt created by a sale on credit is
// closed when that sale is cancelled.

/** Repayments of a credit. A credit saved before this list existed gets one synthetic
 * entry with a fixed id, so every device converts it the same way and merges dedupe it. */
export function paymentsOf(credit: Credit): CreditPayment[] {
  if (Array.isArray(credit.payments)) return credit.payments;
  return credit.paid > 0 ? [{ id: `initial-${credit.id}`, amount: credit.paid, at: "" }] : [];
}

const total = (payments: CreditPayment[]) => payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);

export function addPayment(credit: Credit, amount: number, id: string = crypto.randomUUID(), at: string = new Date().toISOString()): Credit {
  const payments = [...paymentsOf(credit), { id, amount, at }];
  return { ...credit, payments, paid: Math.min(credit.amount, total(payments)) };
}

/** Union of the repayments seen by two devices, oldest first. */
export function unionPayments(...lists: Array<CreditPayment[] | undefined>): CreditPayment[] {
  const byId = new Map<string, CreditPayment>();
  for (const list of lists) for (const payment of list || []) if (payment && typeof payment.id === "string" && !byId.has(payment.id)) byId.set(payment.id, payment);
  return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at));
}

/** `paid` always follows the list once it exists. */
export function withPaidFromPayments(credit: Credit): Credit {
  if (!Array.isArray(credit.payments)) return credit;
  return { ...credit, paid: Math.min(credit.amount, total(credit.payments)) };
}

const belongsToSale = (credit: Credit, saleId: string) => credit.saleId === saleId || (!credit.saleId && credit.reason === `Vente ${saleId}`);

/** Closes the debts of a cancelled sale: what the customer still owed is dropped,
 * what they already paid is reported so it can be refunded. */
export function closeSaleCredits(credits: Credit[], saleId: string): { credits: Credit[]; refunds: Array<{ customer: string; paid: number }> } {
  const refunds: Array<{ customer: string; paid: number }> = [];
  const next = credits.map((credit) => {
    if (credit.cancelled || !belongsToSale(credit, saleId)) return credit;
    if (credit.paid > 0) refunds.push({ customer: credit.customer, paid: credit.paid });
    return { ...credit, amount: credit.paid, cancelled: true, reason: `${credit.reason} · vente annulée`.slice(0, 200) };
  });
  return { credits: next, refunds };
}
