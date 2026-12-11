import { env } from "../../server/runtime.ts";
import { withKeyLock } from "../../server/locks.ts";
import type { ChatGPTUser } from "../chatgpt-auth";
import { appendAccessAudit } from "./access-audit";
import { extraShopId, isShopId } from "./shops";

// Multi-boutiques (lot 4): move stock from one of the owner's shops to another. Both shop
// copies change in one transaction, under both sync locks (taken in a fixed order), and
// get a new version: every phone then merges the move with its own unsent sales, like any
// change made on another device. Each shop's journal records its side of the move.

type Product = { id: number; name: string; emoji?: string; price: number; cost?: number; stock?: number; min?: number; unit: string; qrId?: string; [key: string]: unknown };
type Snapshot = { shop?: { name?: string } | null; products?: Product[]; [key: string]: unknown };
export type TransferResult = { ok: true; duplicate?: boolean; fromStock: number; toStock: number } | { ok: false; status: number; error: string };

const fail = (status: number, error: string): TransferResult => ({ ok: false, status, error });
const sameProduct = (a: Product, b: Product) => a.name.trim().toLocaleLowerCase("fr") === b.name.trim().toLocaleLowerCase("fr") && a.unit === b.unit;
const round = (value: number) => Math.round(value * 1000) / 1000;

const owns = async (user: ChatGPTUser, shopId: string) => shopId === user.userId || await extraShopId(user.userId, shopId);

export async function transferStock(user: ChatGPTUser, body: { from?: unknown; to?: unknown; productId?: unknown; qty?: unknown; transferId?: unknown }): Promise<TransferResult> {
  const { from, to, productId, transferId } = body;
  const qty = typeof body.qty === "number" ? round(body.qty) : NaN;
  if (!isShopId(from) || !isShopId(to) || from === to) return fail(400, "Choisissez deux magasins différents.");
  if (!Number.isInteger(productId)) return fail(400, "Produit inconnu.");
  if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) return fail(400, "Quantité invalide.");
  if (typeof transferId !== "string" || !/^[0-9a-f-]{36}$/i.test(transferId)) return fail(400, "Transfert invalide.");
  if (!(await owns(user, from)) || !(await owns(user, to))) return fail(403, "Seuls vos propres magasins peuvent échanger du stock.");

  const [first, second] = [from, to].sort();
  return withKeyLock(`sync:${first}`, () => withKeyLock(`sync:${second}`, async (): Promise<TransferResult> => {
    const done = await env.DB.prepare("SELECT after_json FROM access_audit_events WHERE owner_id = ? AND action = 'stock_adjusted' AND json_extract(metadata, '$.transferId') = ? LIMIT 1").bind(from, transferId).first<{ after_json: string }>();
    if (done) return { ok: true, duplicate: true, fromStock: NaN, toStock: NaN };

    const rows = await env.DB.prepare("SELECT owner_id, payload FROM user_snapshots WHERE owner_id IN (?, ?)").bind(from, to).all<{ owner_id: string; payload: string }>();
    const read = (id: string): Snapshot | null => { try { const row = rows.results.find((entry) => entry.owner_id === id); return row ? JSON.parse(row.payload) : null; } catch { return null; } };
    const source = read(from), target = read(to);
    if (!source?.shop || !target?.shop) return fail(409, "Configurez d’abord les deux magasins (nom et devise).");
    const products = source.products || [];
    const moved = products.find((product) => product.id === productId);
    if (!moved) return fail(404, "Ce produit n’existe plus dans le magasin de départ.");
    const available = Number(moved.stock) || 0;
    if (available < qty) return fail(409, `Stock insuffisant : ${available} ${moved.unit} disponible${available > 1 ? "s" : ""}.`);

    const fromStock = round(available - qty);
    source.products = products.map((product) => product.id === moved.id ? { ...product, stock: fromStock } : product);
    const targetProducts = target.products || [];
    const existing = targetProducts.find((product) => sameProduct(product, moved));
    let toStock: number;
    if (existing) {
      toStock = round((Number(existing.stock) || 0) + qty);
      target.products = targetProducts.map((product) => product.id === existing.id ? { ...product, stock: toStock } : product);
    } else {
      // First arrival in this shop: same card, its own id and its own QR.
      toStock = qty;
      const id = targetProducts.reduce((max, product) => Math.max(max, Number(product.id) || 0), 0) + 1;
      target.products = [...targetProducts, { id, name: moved.name, emoji: moved.emoji || "", price: moved.price, cost: moved.cost ?? 0, stock: qty, min: moved.min ?? 0, unit: moved.unit, qrId: crypto.randomUUID() }];
    }

    const savedAt = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE user_snapshots SET payload = ?, updated_at = ? WHERE owner_id = ?").bind(JSON.stringify(source), savedAt, from),
      env.DB.prepare("UPDATE user_snapshots SET payload = ?, updated_at = ? WHERE owner_id = ?").bind(JSON.stringify(target), savedAt, to),
    ]);
    const fromName = source.shop.name || "Magasin", toName = target.shop.name || "Magasin";
    const common = { actorUserId: user.userId, actorEmail: user.email, subjectUserId: user.userId, action: "stock_adjusted" as const };
    const metadata = { transferId, from, to, role: "owner", actorName: user.displayName, savedAt };
    await appendAccessAudit({ ...common, ownerId: from, reason: `Transfert vers ${toName} · ${qty} ${moved.unit} ${moved.name}`, after: [{ product: moved.name, before: available, after: fromStock, delta: -qty, transfer: toName }], metadata });
    await appendAccessAudit({ ...common, ownerId: to, reason: `Transfert depuis ${fromName} · ${qty} ${moved.unit} ${moved.name}`, after: [{ product: moved.name, before: round(toStock - qty), after: toStock, delta: qty, transfer: fromName }], metadata });
    return { ok: true, fromStock, toStock };
  }));
}
