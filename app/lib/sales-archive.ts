import { env } from "../../server/runtime.ts";

// Server sales history: every sale ever synced, while the shop copy keeps only recent
// ones (see sales-window.ts). A sale's content never changes once written; only its
// cancellation can be added, never removed.

type ArchivedSale = { id: string; createdAt?: string; cancelled?: boolean };

/** Ids among `ids` already in this shop's sales history. */
export async function archivedSaleIds(ownerId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await env.DB.prepare("SELECT sale_id FROM shop_sales WHERE owner_id = ? AND sale_id IN (SELECT value FROM json_each(?))")
    .bind(ownerId, JSON.stringify(ids)).all<{ sale_id: string }>();
  return new Set(rows.results.map((row) => row.sale_id));
}

/** Insert new sales and record cancellations. `cancelOnly` sales only add a cancellation. */
export function archiveStatements(ownerId: string, sales: ArchivedSale[], fallbackDate: string) {
  return sales.filter((sale) => typeof sale.id === "string" && sale.id.length > 0 && sale.id.length <= 80).map((sale) => env.DB.prepare(
    `INSERT INTO shop_sales(owner_id, sale_id, created_at, cancelled, payload, updated_at) VALUES(?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_id, sale_id) DO UPDATE SET
       cancelled = 1,
       payload = json_set(shop_sales.payload, '$.cancelled', json('true')),
       updated_at = excluded.updated_at
     WHERE excluded.cancelled = 1 AND shop_sales.cancelled = 0`,
  ).bind(ownerId, sale.id, typeof sale.createdAt === "string" && sale.createdAt ? sale.createdAt.slice(0, 40) : fallbackDate, sale.cancelled ? 1 : 0, JSON.stringify(sale), fallbackDate));
}

/** Cancellations of sales no longer in the shop copy: only the flag is recorded. */
export function archiveCancellationStatements(ownerId: string, saleIds: string[], savedAt: string) {
  return saleIds.map((id) => env.DB.prepare(
    "UPDATE shop_sales SET cancelled = 1, payload = json_set(payload, '$.cancelled', json('true')), updated_at = ? WHERE owner_id = ? AND sale_id = ? AND cancelled = 0",
  ).bind(savedAt, ownerId, id));
}

export async function archivedSalesById<T>(ownerId: string, ids: string[]): Promise<Map<string, T>> {
  if (!ids.length) return new Map();
  const rows = await env.DB.prepare("SELECT sale_id, payload FROM shop_sales WHERE owner_id = ? AND sale_id IN (SELECT value FROM json_each(?))")
    .bind(ownerId, JSON.stringify(ids)).all<{ sale_id: string; payload: string }>();
  const out = new Map<string, T>();
  for (const row of rows.results) {
    try { out.set(row.sale_id, JSON.parse(row.payload) as T); } catch { /* unreadable row: skipped */ }
  }
  return out;
}

/** One page of history, newest first. The cursor is the last row of the previous page. */
export async function salesPage<T>(ownerId: string, cursor: { createdAt: string; id: string } | null, limit: number) {
  const rows = cursor
    ? await env.DB.prepare("SELECT sale_id, created_at, payload FROM shop_sales WHERE owner_id = ? AND (created_at < ? OR (created_at = ? AND sale_id < ?)) ORDER BY created_at DESC, sale_id DESC LIMIT ?")
      .bind(ownerId, cursor.createdAt, cursor.createdAt, cursor.id, limit + 1).all<{ sale_id: string; created_at: string; payload: string }>()
    : await env.DB.prepare("SELECT sale_id, created_at, payload FROM shop_sales WHERE owner_id = ? ORDER BY created_at DESC, sale_id DESC LIMIT ?")
      .bind(ownerId, limit + 1).all<{ sale_id: string; created_at: string; payload: string }>();
  const page = rows.results.slice(0, limit);
  const last = page[page.length - 1];
  const sales: T[] = [];
  for (const row of page) {
    try { sales.push(JSON.parse(row.payload) as T); } catch { /* unreadable row: skipped */ }
  }
  return { sales, next: rows.results.length > limit && last ? { createdAt: last.created_at, id: last.sale_id } : null };
}

/** Every sale between two instants (end excluded), for the owner's report over a period. */
export async function salesBetween<T>(ownerId: string, start: string, end: string): Promise<T[]> {
  const rows = await env.DB.prepare("SELECT payload FROM shop_sales WHERE owner_id = ? AND created_at >= ? AND created_at < ?")
    .bind(ownerId, start, end).all<{ payload: string }>();
  return rows.results.flatMap((row) => { try { return [JSON.parse(row.payload) as T]; } catch { return []; } });
}
