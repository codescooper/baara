// The shop copy (snapshot) and the phone keep only recent sales; every sale is also kept
// in the server's sales history (`shop_sales`), read page by page. Without this, a busy
// shop reached the 750 KB snapshot limit after about 3 000 sales and stopped syncing.

export const SALES_WINDOW_DAYS = 31;
export const SALES_WINDOW_MAX = 1000;
const DAY_MS = 86_400_000;
// The last two days stay whatever their number: today's cash and the closing need them.
const ALWAYS_KEEP_MS = 2 * DAY_MS;

type Dated = { id: string; createdAt?: string };

const timeOf = (sale: Dated) => {
  const time = Date.parse(sale.createdAt || "");
  // An undated sale cannot be placed in time: keep it rather than hide it.
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
};

/** Sales kept in the shop copy. Returns the same array when nothing is removed. */
export function recentSales<T extends Dated>(sales: T[], now = Date.now()): T[] {
  const cutoff = now - SALES_WINDOW_DAYS * DAY_MS;
  const inWindow = sales.filter((sale) => timeOf(sale) >= cutoff);
  let kept = inWindow;
  if (inWindow.length > SALES_WINDOW_MAX) {
    const newest = [...inWindow].sort((a, b) => timeOf(b) - timeOf(a));
    const keep = new Set(newest.filter((sale, index) => index < SALES_WINDOW_MAX || timeOf(sale) >= now - ALWAYS_KEEP_MS).map((sale) => sale.id));
    kept = inWindow.filter((sale) => keep.has(sale.id));
  }
  return kept.length === sales.length ? sales : kept;
}
