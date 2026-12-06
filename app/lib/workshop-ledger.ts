import type { PaymentMethod, Repair } from "./bej-repairs";
import { formatDate } from "./utils";

// Links the workshop to the shop copy: a part used in a repair leaves the stock, and the
// payment collected at hand-back becomes a cash-register sale. Pure functions: the route
// applies them inside the shop lock and one database transaction.

type Product = { id: number; name: string; stock?: number; cost?: number } & Record<string, unknown>;
export type ShopCopy = { shop?: { name?: string; currency?: string }; products?: Product[]; sales?: RepairSale[] } & Record<string, unknown>;
export type RepairSale = {
  id: string; qrToken: string; total: number; method: PaymentMethod; date: string; createdAt: string;
  repairId: string; items: Array<{ name: string; qty: number; price: number; cost: number }>;
};

export const stockOf = (copy: ShopCopy, productId: number) => {
  const product = (copy.products || []).find((p) => p.id === productId);
  return product ? { id: product.id, name: String(product.name), stock: Math.max(0, Number(product.stock) || 0) } : undefined;
};

export function withPartTaken(copy: ShopCopy, productId: number, qty: number): ShopCopy {
  return { ...copy, products: (copy.products || []).map((p) => p.id === productId ? { ...p, stock: Math.max(0, (Number(p.stock) || 0) - qty) } : p) };
}

/** Purchase cost of the parts used, so the shop's profit counts them. Never sent to staff. */
export function partsCost(copy: ShopCopy, repair: Repair) {
  const cost = new Map((copy.products || []).map((p) => [p.id, Math.max(0, Number(p.cost) || 0)]));
  return (repair.parts || []).reduce((sum, part) => sum + (cost.get(part.productId) || 0) * part.qty, 0);
}

export function repairSale(repair: Repair, method: PaymentMethod, at: string, cost: number, random = crypto.randomUUID()): RepairSale {
  const label = ("Réparation · " + repair.device + (repair.reference ? " · " + repair.reference : "")).slice(0, 160);
  return {
    id: "BA-R" + Date.parse(at).toString(36).toUpperCase() + "-" + random.slice(0, 6).toUpperCase(),
    qrToken: random, total: repair.paid, method, date: formatDate(new Date(at)), createdAt: at, repairId: repair.id,
    items: [{ name: label, qty: 1, price: repair.paid, cost }],
  };
}

export const withSale = (copy: ShopCopy, sale: RepairSale): ShopCopy => ({ ...copy, sales: [sale, ...(copy.sales || [])] });
