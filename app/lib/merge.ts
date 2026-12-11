import type { AppState } from "./sync";
import type { Credit, CreditPayment } from "../types";
import { paymentsOf, unionPayments, withPaidFromPayments } from "./credit-ledger.ts";

// Three-way merge of shop snapshots. `base` is the last copy both this device and the
// server agreed on (the acknowledged copy), `local` is this device, `cloud` the server.
// Additions from both sides are kept, stock and credit repayments are merged as deltas,
// a cancellation always wins. Only the same field edited differently on both sides is a
// real conflict and is left to the shopkeeper.

type Row = { id: string | number } & Record<string, unknown>;
type FieldRule = (base: unknown, local: unknown, cloud: unknown) => unknown;
type ListOptions = { label: string; newFirst: boolean; rules?: Record<string, FieldRule>; prefer?: Prefer; baseless?: string[] };

// `oversold`: products sold on several devices beyond the stock, floored at 0.
export type MergeResult = { state: AppState; conflicts: string[]; oversold: string[] };
export type Prefer = "local" | "cloud";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const CONFLICT = Symbol("conflict");

const numericDelta: FieldRule = (base, local, cloud) => {
  const b = Number(base) || 0, l = Number(local) || 0, c = Number(cloud) || 0;
  return c + (l - b);
};
// Same value on both sides is most likely the same repayment already saved on the server.
const repaymentDelta: FieldRule = (base, local, cloud) => same(local, cloud) ? local : numericDelta(base, local, cloud);
const sticky: FieldRule = (_base, local, cloud) => local === true || cloud === true;
// Repayments are kept one by one: both devices' lists are joined, never compared (AUDIT P1-2).
const paymentUnion: FieldRule = (_base, local, cloud) => unionPayments(local as CreditPayment[] | undefined, cloud as CreditPayment[] | undefined);

type SaleLike = { id: string; cancelled?: boolean; items?: Array<{ productId?: number; qty?: number }> };
const saleEffect = (sale: SaleLike, sign: number, into: Map<number, number>) => {
  for (const item of sale.items || []) {
    if (!item.productId || !Number.isFinite(item.qty)) continue;
    into.set(item.productId, (into.get(item.productId) || 0) + sign * Number(item.qty));
  }
};

// Stock is merged as cloud + local delta. A sale (or cancellation) already present on
// both sides was counted in both deltas, e.g. when a save reached the server but its
// answer was lost: add it back once so it is not applied twice.
function doubleCountedStock(base: AppState, local: AppState, cloud: AppState) {
  const baseSales = new Map((base.sales as SaleLike[]).map((sale) => [sale.id, sale]));
  const cloudSales = new Map((cloud.sales as SaleLike[]).map((sale) => [sale.id, sale]));
  const fix = new Map<number, number>();
  for (const sale of local.sales as SaleLike[]) {
    const remote = cloudSales.get(sale.id);
    if (!remote) continue;
    const before = baseSales.get(sale.id);
    if (!before) {
      // Created on both sides: each side removed the quantities once if not cancelled.
      if (!sale.cancelled && !remote.cancelled) saleEffect(sale, 1, fix);
    } else if (!before.cancelled && sale.cancelled && remote.cancelled) {
      // Cancelled on both sides: each side put the quantities back once.
      saleEffect(sale, -1, fix);
    }
  }
  return fix;
}

function mergeFields(base: Record<string, unknown> | undefined, local: Record<string, unknown>, cloud: Record<string, unknown>, rules: Record<string, FieldRule> = {}, prefer: Prefer = "local", baseless: string[] = []) {
  const out: Record<string, unknown> = {};
  const conflicting: string[] = [];
  for (const key of new Set([...Object.keys(local), ...Object.keys(cloud)])) {
    const b = base?.[key], l = local[key], c = cloud[key];
    let value: unknown;
    if (rules[key] && (base || baseless.includes(key))) value = rules[key](b, l, c);
    else if (same(l, c)) value = l;
    else if (base && same(l, b)) value = c;
    else if (base && same(c, b)) value = l;
    else value = CONFLICT;
    if (value === CONFLICT) { conflicting.push(key); value = prefer === "local" ? l : c; }
    if (value !== undefined) out[key] = value;
  }
  return { value: out, conflicting };
}

function mergeList<T extends Row>(base: T[], local: T[], cloud: T[], options: ListOptions, conflicts: string[]): T[] {
  const baseById = new Map(base.map((row) => [row.id, row]));
  const localById = new Map(local.map((row) => [row.id, row]));
  const merged: T[] = [];
  for (const row of cloud) {
    const b = baseById.get(row.id), l = localById.get(row.id);
    if (!l) {
      // Deleted on this device: honour it only if nobody touched it on the server.
      if (b && same(b, row)) continue;
      merged.push(row);
      continue;
    }
    // Identical copies can still hide two separate changes (two phones each selling one
    // unit both show stock 4): fields with a merge rule are always merged from the base.
    if (same(l, row) && !(b && options.rules)) { merged.push(row); continue; }
    const { value, conflicting } = mergeFields(b, l, row, options.rules, options.prefer, options.baseless);
    if (conflicting.length) conflicts.push(`${options.label} ${String(row.name ?? row.label ?? row.customer ?? row.id)} : ${conflicting.join(", ")}`);
    merged.push(value as T);
  }
  const cloudIds = new Set(cloud.map((row) => row.id));
  const added = local.filter((row) => {
    if (cloudIds.has(row.id)) return false;
    const b = baseById.get(row.id);
    // Removed on the server: keep it only if this device changed it since.
    return !b || !same(b, row);
  });
  return options.newFirst ? [...added, ...merged] : [...merged, ...added];
}

// `prefer` decides the fields changed differently on both sides (the shopkeeper's choice);
// additions from both sides are kept whatever the choice.
export function mergeSnapshots(base: AppState | null, local: AppState, cloud: AppState | null, prefer: Prefer = "local"): MergeResult {
  if (!cloud) return { state: local, conflicts: [], oversold: [] };
  if (base && same(local, base)) return { state: cloud, conflicts: [], oversold: [] };
  if (same(local, cloud)) return { state: cloud, conflicts: [], oversold: [] };
  const empty: AppState = { shop: null, products: [], expenses: [], sales: [], credits: [] };
  const b = base || empty;
  const conflicts: string[] = [];
  let shop = cloud.shop;
  if (local.shop && cloud.shop) {
    const { value, conflicting } = mergeFields((b.shop || undefined) as Record<string, unknown> | undefined, local.shop as Record<string, unknown>, cloud.shop as Record<string, unknown>, {}, prefer);
    if (conflicting.length) conflicts.push(`Boutique : ${conflicting.join(", ")}`);
    shop = value as AppState["shop"];
  } else shop = cloud.shop || local.shop;
  const state: AppState = {
    shop,
    products: mergeList(b.products as unknown as Row[], local.products as unknown as Row[], cloud.products as unknown as Row[], { label: "Produit", newFirst: false, rules: { stock: numericDelta }, prefer }, conflicts) as unknown as AppState["products"],
    sales: mergeList(b.sales as unknown as Row[], local.sales as unknown as Row[], cloud.sales as unknown as Row[], { label: "Vente", newFirst: true, rules: { cancelled: sticky }, prefer }, conflicts) as unknown as AppState["sales"],
    expenses: mergeList(b.expenses as unknown as Row[], local.expenses as unknown as Row[], cloud.expenses as unknown as Row[], { label: "Dépense", newFirst: true, prefer }, conflicts) as unknown as AppState["expenses"],
    credits: mergeList(withPaymentLists(b.credits, local.credits, cloud.credits), withPaymentLists(local.credits, b.credits, cloud.credits), withPaymentLists(cloud.credits, b.credits, local.credits),
      { label: "Crédit", newFirst: true, rules: { paid: repaymentDelta, payments: paymentUnion, cancelled: sticky }, baseless: ["payments", "cancelled"], prefer }, conflicts) as unknown as AppState["credits"],
  };
  const fix = doubleCountedStock(b, local, cloud);
  const oversold: string[] = [];
  const baseProducts = new Set(b.products.map((product) => product.id));
  const localProducts = new Map(local.products.map((product) => [product.id, product]));
  const cloudProducts = new Map(cloud.products.map((product) => [product.id, product]));
  state.products = state.products.map((product) => {
    // The delta rule ran wherever both sides hold a known product.
    const merged = baseProducts.has(product.id) && localProducts.has(product.id) && cloudProducts.has(product.id);
    const extra = merged ? fix.get(product.id) || 0 : 0;
    const stock = product.stock + extra;
    // Two devices sold more than the stock: never a negative stock (the server refuses
    // it), but the shopkeeper is told so the shelf can be counted.
    if (stock < 0) { oversold.push(`${product.name} : ${-stock} vendu${-stock > 1 ? "s" : ""} en trop`); return { ...product, stock: 0 }; }
    return extra ? { ...product, stock } : product;
  });
  // Once a credit has its list of repayments, the paid total follows that list.
  state.credits = state.credits.map((credit) => withPaidFromPayments(credit)).map((credit) => credit.paid > credit.amount ? { ...credit, paid: credit.amount } : credit);
  return { state, conflicts, oversold };
}

// A credit known with its repayment list on one side and as a bare total on another
// (older app version) is converted the same way everywhere before merging.
function withPaymentLists(list: Credit[], ...others: Credit[][]): Row[] {
  const listed = new Set(others.flatMap((rows) => rows.filter((credit) => Array.isArray(credit.payments)).map((credit) => credit.id)));
  return list.map((credit) => !Array.isArray(credit.payments) && listed.has(credit.id) ? { ...credit, payments: paymentsOf(credit) } : credit) as unknown as Row[];
}
