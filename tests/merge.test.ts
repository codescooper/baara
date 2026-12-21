import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { mergeSnapshots } from "../app/lib/merge.ts";
import type { AppState } from "../app/lib/sync.ts";

register("./helpers/next-resolve.mjs", import.meta.url);

const shop = { name: "Boutique", owner: "Awa", phone: "", city: "Abidjan", country: "CI", currency: "FCFA" } as unknown as AppState["shop"];
const riz = { id: 1, name: "Riz", emoji: "🍚", price: 500, cost: 400, stock: 10, min: 2, unit: "kg" };
const savon = { id: 2, name: "Savon", emoji: "🧼", price: 300, cost: 200, stock: 5, min: 1, unit: "pièce" };
const sale = (id: string, productId: number, qty: number, cancelled = false) => ({ id, items: [{ productId, name: "x", qty, price: 500, cost: 400 }], total: 500 * qty, method: "Espèces", date: "", createdAt: "2026-12-02T10:00:00.000Z", ...(cancelled ? { cancelled: true } : {}) });
const state = (over: Partial<AppState> = {}): AppState => ({ shop, products: [riz, savon], sales: [], expenses: [], credits: [], ...over } as AppState);

test("deux appareils qui vendent le même produit : les deux ventes et les deux baisses de stock sont gardées", () => {
  const base = state();
  const local = state({ products: [{ ...riz, stock: 9 }, savon], sales: [sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, stock: 8 }, savon], sales: [sale("B", 1, 2)] } as unknown as Partial<AppState>);
  const { state: merged, conflicts } = mergeSnapshots(base, local, cloud);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(merged.sales.map((s) => s.id), ["A", "B"]);
  assert.equal(merged.products.find((p) => p.id === 1)!.stock, 7);
});

test("une vente déjà enregistrée sur le serveur (réponse perdue) n'est pas décomptée deux fois", () => {
  const base = state();
  const local = state({ products: [{ ...riz, stock: 9, price: 550 }, savon], sales: [sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, stock: 9 }, savon], sales: [sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const { state: merged, conflicts } = mergeSnapshots(base, local, cloud);
  assert.deepEqual(conflicts, []);
  assert.equal(merged.sales.length, 1);
  const product = merged.products.find((p) => p.id === 1)!;
  assert.equal(product.stock, 9);
  assert.equal(product.price, 550);
});

test("une annulation faite sur un appareil gagne et remet le stock une seule fois", () => {
  const base = state({ products: [{ ...riz, stock: 9 }, savon], sales: [sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const local = state({ products: [{ ...riz, stock: 10 }, savon], sales: [sale("A", 1, 1, true)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, stock: 8 }, savon], sales: [sale("B", 1, 1), sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const { state: merged, conflicts } = mergeSnapshots(base, local, cloud);
  assert.deepEqual(conflicts, []);
  assert.equal(merged.sales.find((s) => s.id === "A")!.cancelled, true);
  assert.equal(merged.products.find((p) => p.id === 1)!.stock, 9);
});

test("dépenses et crédits ajoutés des deux côtés sont tous gardés, versements cumulés sans dépasser la dette", () => {
  const credit = { id: 7, customer: "Koffi", phone: "", amount: 10000, paid: 2000, due: "", reason: "" };
  const base = state({ credits: [credit] });
  const local = state({ expenses: [{ id: 11, label: "Transport", category: "Transport", amount: 1000, date: "", createdAt: "" }], credits: [{ ...credit, paid: 5000 }] } as unknown as Partial<AppState>);
  const cloud = state({ expenses: [{ id: 12, label: "Sacs", category: "Achat", amount: 500, date: "", createdAt: "" }], credits: [{ ...credit, paid: 9000 }] } as unknown as Partial<AppState>);
  const { state: merged, conflicts } = mergeSnapshots(base, local, cloud);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(merged.expenses.map((e) => e.id).sort(), [11, 12]);
  assert.equal(merged.credits[0].paid, 10000);
});

test("le même prix modifié différemment des deux côtés reste un vrai conflit", () => {
  const base = state();
  const local = state({ products: [{ ...riz, price: 600 }, savon] });
  const cloud = state({ products: [{ ...riz, price: 450 }, savon] });
  const { conflicts } = mergeSnapshots(base, local, cloud);
  assert.equal(conflicts.length, 1);
  assert.match(conflicts[0], /Riz : price/);
});

test("sans modification locale, la version du serveur est reprise telle quelle", () => {
  const base = state();
  const cloud = state({ sales: [sale("B", 1, 2)] } as unknown as Partial<AppState>);
  assert.equal(mergeSnapshots(base, base, cloud).state, cloud);
});

test("un produit supprimé sur cet appareil disparaît, sauf s'il a changé sur le serveur", () => {
  const base = state();
  const local = state({ products: [riz] });
  assert.deepEqual(mergeSnapshots(base, local, state()).state.products.map((p) => p.id), [1]);
  const cloud = state({ products: [riz, { ...savon, stock: 4 }] });
  assert.deepEqual(mergeSnapshots(base, local, cloud).state.products.map((p) => p.id), [1, 2]);
});

test("deux ventes d'une unité du même produit donnent la même ligne des deux côtés : le stock baisse de deux", () => {
  const base = state();
  const local = state({ products: [{ ...riz, stock: 9 }, savon], sales: [sale("A", 1, 1)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, stock: 9 }, savon], sales: [sale("B", 1, 1)] } as unknown as Partial<AppState>);
  const { state: merged } = mergeSnapshots(base, local, cloud);
  assert.equal(merged.products.find((p) => p.id === 1)!.stock, 8);
  assert.equal(merged.products.find((p) => p.id === 2)!.stock, 5);
});

test("survente sur deux appareils : stock à 0, jamais négatif, et signalée", () => {
  const base = state({ products: [{ ...riz, stock: 20 }, savon] });
  const local = state({ products: [{ ...riz, stock: 4 }, savon], sales: [sale("A", 1, 16)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, stock: 4 }, savon], sales: [sale("B", 1, 16)] } as unknown as Partial<AppState>);
  const { state: merged, oversold } = mergeSnapshots(base, local, cloud);
  assert.equal(merged.products.find((p) => p.id === 1)!.stock, 0);
  assert.equal(merged.sales.length, 2, "les deux ventes sont gardées");
  assert.equal(oversold.length, 1);
  assert.match(oversold[0], /Riz : 12 vendus en trop/);
});

test("conflit : le choix ne décide que du champ en conflit, les ventes des deux côtés restent", () => {
  const base = state();
  const local = state({ products: [{ ...riz, price: 600 }, savon], sales: [sale("A", 2, 1)] } as unknown as Partial<AppState>);
  const cloud = state({ products: [{ ...riz, price: 450 }, savon], sales: [sale("B", 2, 1)] } as unknown as Partial<AppState>);
  const mine = mergeSnapshots(base, local, cloud, "local").state;
  const theirs = mergeSnapshots(base, local, cloud, "cloud").state;
  assert.equal(mine.products[0].price, 600);
  assert.equal(theirs.products[0].price, 450);
  for (const merged of [mine, theirs]) assert.deepEqual(merged.sales.map((s) => s.id).sort(), ["A", "B"]);
});

// A browser's tabs share one storage. Incident of 21/12/2026: a stale tab merged against
// the base another tab had saved and erased every product that tab had added.
test("à l'ouverture, une copie et une base écrites par deux onglets différents ne font rien supprimer", async () => {
  const store = new Map<string, string>();
  const previous = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  try {
    const { saveLocal, acknowledgeLocal, mergeBase } = await import("../app/lib/sync.ts");
    const key = "v2:[\"a@b.c\",\"shop\"]";
    const full = state(), empty = state({ products: [] });
    // The same tab wrote both: the stored base is trusted, as before.
    saveLocal(key, empty); acknowledgeLocal(key, empty);
    assert.deepEqual(mergeBase(key), empty);
    // Another tab then acknowledged the full copy without touching this stored copy.
    store.set(`baara-sync-ack-tab:${key}`, "autre-onglet"); store.set(`baara-sync-ack:${key}`, JSON.stringify(full));
    assert.equal(mergeBase(key), null);
    const { state: merged } = mergeSnapshots(mergeBase(key), empty, full);
    assert.deepEqual(merged.products.map((p) => p.name), ["Riz", "Savon"]);
    // In a running tab, its own acknowledged copy is the base, whatever the storage holds.
    assert.deepEqual(mergeBase(key, [], { tab: "moi", acknowledged: empty }), empty);
  } finally { (globalThis as { localStorage?: unknown }).localStorage = previous; }
});
