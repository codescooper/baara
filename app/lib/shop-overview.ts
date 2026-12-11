import { env } from "../../server/runtime.ts";
import { dayBounds, dayIn, shopTimeZone } from "./shop-time.ts";

// Multi-boutiques (lot 3): one line per shop for the owner, read on the server from what
// each shop has synced. Today is each shop's own day (its country's time zone). A sale still on a
// phone that has not synced yet is not counted, as everywhere else on the server.

export type ShopOverview = {
  id: string;
  name: string;
  currency: string;
  salesCount: number;
  salesTotal: number;
  cashTotal: number;
  creditDue: number;
  repairsOpen: number;
  repairsReady: number;
  lowStock: number;
  lastSync: string | null;
};

const CLOSED_REPAIRS = ["restitue", "sansReparation", "annule"];

type SnapshotRow = { owner_id: string; payload: string; updated_at: string };
type Product = { stock?: unknown; min?: unknown };
type Credit = { amount?: unknown; paid?: unknown; cancelled?: unknown };

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export async function shopsOverview(shops: Array<{ id: string; name: string }>, now = new Date()): Promise<ShopOverview[]> {
  if (!shops.length) return [];
  const ids = JSON.stringify(shops.map((shop) => shop.id));
  const snapshots = new Map((await env.DB.prepare("SELECT owner_id, payload, updated_at FROM user_snapshots WHERE owner_id IN (SELECT value FROM json_each(?))")
    .bind(ids).all<SnapshotRow>()).results.map((row) => [row.owner_id, row]));
  // Today in each shop's own country (AUDIT P1-12): created_at is the sale's UTC ISO time.
  const sales: Array<{ owner_id: string; n: number; total: number; cash: number }> = [];
  for (const shop of shops) {
    let country: unknown;
    try { country = (JSON.parse(snapshots.get(shop.id)?.payload || "{}") as { shop?: { country?: unknown } }).shop?.country; } catch { country = undefined; }
    const zone = shopTimeZone({ country });
    const { start, end } = dayBounds(dayIn(now, zone), zone);
    const row = await env.DB.prepare(
      "SELECT ? AS owner_id, count(*) AS n, COALESCE(sum(json_extract(payload, '$.total')), 0) AS total, COALESCE(sum(CASE WHEN json_extract(payload, '$.method') = 'Espèces' THEN json_extract(payload, '$.total') ELSE 0 END), 0) AS cash FROM shop_sales WHERE owner_id = ? AND cancelled = 0 AND created_at >= ? AND created_at < ?",
    ).bind(shop.id, shop.id, start, end).first<{ owner_id: string; n: number; total: number; cash: number }>();
    if (row) sales.push(row);
  }
  const repairs = (await env.DB.prepare(
    `SELECT owner, sum(CASE WHEN json_extract(payload, '$.status') NOT IN (${CLOSED_REPAIRS.map(() => "?").join(",")}) THEN 1 ELSE 0 END) AS open, sum(CASE WHEN json_extract(payload, '$.status') = 'pret' THEN 1 ELSE 0 END) AS ready FROM bej_repairs WHERE owner IN (SELECT value FROM json_each(?)) GROUP BY owner`,
  ).bind(...CLOSED_REPAIRS, ids).all<{ owner: string; open: number; ready: number }>()).results;

  return shops.map((shop) => {
    const row = snapshots.get(shop.id);
    let payload: { shop?: { name?: string; currency?: string } | null; products?: Product[]; credits?: Credit[] } = {};
    try { payload = row ? JSON.parse(row.payload) : {}; } catch { payload = {}; }
    const sold = sales.find((entry) => entry.owner_id === shop.id);
    const repair = repairs.find((entry) => entry.owner === shop.id);
    const products = Array.isArray(payload.products) ? payload.products : [];
    const credits = Array.isArray(payload.credits) ? payload.credits : [];
    return {
      id: shop.id,
      name: payload.shop?.name || shop.name,
      currency: payload.shop?.currency || "FCFA",
      salesCount: sold?.n ?? 0,
      salesTotal: Math.round(sold?.total ?? 0),
      cashTotal: Math.round(sold?.cash ?? 0),
      creditDue: Math.round(credits.filter((credit) => credit.cancelled !== true).reduce((sum, credit) => sum + Math.max(0, num(credit.amount) - num(credit.paid)), 0)),
      repairsOpen: repair?.open ?? 0,
      repairsReady: repair?.ready ?? 0,
      lowStock: products.filter((product) => num(product.stock) <= num(product.min)).length,
      lastSync: row?.updated_at ?? null,
    };
  });
}
