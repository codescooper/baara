import * as workshopRoute from "../../api/bej-reparations/route";
import * as eventsRoute from "../../api/events/route";
import * as salesRoute from "../../api/sales/route";
import * as syncRoute from "../../api/sync/route";
import type { Credit, Expense, Product, Receipt, ReceiptItem, Shop, ShopPermissions, ShopRole } from "../../types";
import { labels as repairLabels, moves as repairMoves, PART_STATUSES, PAYMENT_METHODS as REPAIR_PAYMENT_METHODS, uuidOK, type Repair, type Status as RepairStatus } from "../bej-repairs";
import { addPayment } from "../credit-ledger";
import { roleLabels } from "../permissions";
import { SALES_WINDOW_DAYS } from "../sales-window";
import { dayBounds, dayIn, shopTimeZone } from "../shop-time";
import { decrementStock, EXPENSE_CATEGORIES, generateReceiptId, isDivisible, lineTotal, normalizeSearch, operatingExpenses, PRODUCT_UNITS, roundQty } from "../utils";
import { actingIdentity } from "./acting-identity";
import type { AssistantSession } from "./oauth";

// Assistant du commerçant (MCP) — the tools. Every tool goes through the same route
// handlers as the phones (sync, events, sales history), called here in-process with the
// assistant's identity (acting-identity.ts). Nothing is re-implemented: role rights, the
// cashier stock limit, receipts, the sales history, the audit trail and the conflict check
// between devices are the ones of those handlers. A write is "read the shop copy, change
// it like the app would, send it back with its version"; when a phone saved in between,
// the server answers 409 and the tool starts again from the fresh copy.

export class ToolError extends Error {}

export type ToolContext = { origin: string; session: AssistantSession };
type Snapshot = { shop?: Shop | null; products?: Product[]; sales?: Receipt[]; expenses?: Expense[]; credits?: Credit[]; [key: string]: unknown };
type ShopState = { snapshot: Snapshot & { shop: Shop }; updatedAt: string | null; role: ShopRole; permissions: ShopPermissions };
type Args = Record<string, unknown>;

const NOT_ALLOWED = "Votre profil dans cette boutique ne permet pas cette action.";
const fail = (message: string): never => { throw new ToolError(message); };

async function body<T>(response: Response): Promise<T & { error?: string }> {
  try { return await response.json() as T & { error?: string }; } catch { return {} as T & { error?: string }; }
}

async function readShop(context: ToolContext): Promise<ShopState> {
  const response = await syncRoute.GET(new Request(`${context.origin}/api/sync`));
  const data = await body<{ snapshot: Snapshot | null; updatedAt: string | null; user?: { role: ShopRole; permissions: ShopPermissions } }>(response);
  if (!response.ok || !data.user) throw new ToolError(data.error || "La boutique est indisponible pour le moment.");
  if (!data.snapshot?.shop) throw new ToolError("Cette boutique n’est pas encore configurée. Ouvrez BARAFOR une première fois pour la créer.");
  return { snapshot: data.snapshot as ShopState["snapshot"], updatedAt: data.updatedAt, role: data.user.role, permissions: data.user.permissions };
}

async function writeShop<T>(context: ToolContext, change: (state: ShopState) => { next: Snapshot; result: T }): Promise<{ result: T; corrected: string[] }> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const state = await readShop(context);
    const { next, result } = change(state);
    const response = await syncRoute.PUT(new Request(`${context.origin}/api/sync`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-barafor-shop": context.session.shopId,
        "x-barafor-push": crypto.randomUUID(),
        ...(state.updatedAt ? { "x-barafor-version": state.updatedAt } : {}),
      },
      body: JSON.stringify(next),
    }));
    if (response.status === 409) continue;
    const data = await body<{ corrected?: string[] }>(response);
    if (!response.ok) throw new ToolError(data.error || "L’enregistrement a été refusé.");
    return { result, corrected: data.corrected || [] };
  }
  throw new ToolError("La boutique est modifiée au même moment sur un autre appareil. Rien n’a été enregistré : réessayez dans un instant.");
}

/** Journal line, like the app writes after an operation. A failure here never undoes the
 * operation itself (the phones behave the same way when the network drops in between). */
async function journal(context: ToolContext, eventType: string, label: string, amount: number, metadata: Record<string, unknown>) {
  try {
    await eventsRoute.POST(new Request(`${context.origin}/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-barafor-shop": context.session.shopId },
      body: JSON.stringify({ eventType, label, amount, metadata: { ...metadata, assistant: context.session.assistantName }, clientRef: crypto.randomUUID(), occurredAt: new Date().toISOString() }),
    }));
  } catch { /* the operation is saved; only its journal line is missing */ }
}

// ---- argument helpers -------------------------------------------------------------------
const text = (value: unknown, label: string, max: number, min = 1) => {
  const clean = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().replace(/\s+/g, " ") : "";
  if (clean.length < min || clean.length > max) fail(`« ${label} » doit contenir entre ${min} et ${max} caractères.`);
  return clean;
};
const optionalText = (value: unknown, label: string, max: number) => value === undefined || value === null || value === "" ? "" : text(value, label, max);
const amountOf = (value: unknown, label: string, min = 1) => {
  const amount = typeof value === "number" ? Math.round(value) : NaN;
  if (!Number.isFinite(amount) || amount < min || amount > 1_000_000_000) fail(`« ${label} » doit être un nombre entier entre ${min} et 1 000 000 000.`);
  return amount;
};
const quantityOf = (value: unknown, label: string, divisible: boolean, min = 0) => {
  const quantity = typeof value === "number" ? (divisible ? roundQty(value) : value) : NaN;
  if (!Number.isFinite(quantity) || quantity < min || quantity > 100_000) fail(`« ${label} » doit être un nombre entre ${min} et 100 000.`);
  if (!divisible && !Number.isInteger(quantity)) fail(`« ${label} » doit être un nombre entier (seuls les produits au kg ou au litre se vendent en fraction).`);
  return quantity;
};
const findProduct = (products: Product[], id: unknown) =>
  products.find((product) => product.id === id) ?? fail(`Produit inconnu (identifiant ${String(id)}). Utilisez lister_produits pour trouver le bon identifiant.`);

const productView = (product: Product, showCost: boolean) => ({
  id: product.id, nom: product.name, prix_vente: product.price, stock: product.stock, seuil_alerte: product.min, unite: product.unit,
  stock_bas: product.stock <= product.min, ...(showCost ? { prix_achat: product.cost } : {}),
});
const saleView = (sale: Receipt) => ({
  id: sale.id, date: sale.createdAt || sale.date, total: sale.total, mode_paiement: sale.method, annulee: sale.cancelled === true,
  articles: (sale.items || []).map((item) => ({ nom: item.name, quantite: item.qty, prix_unitaire: item.price })),
});
const within = (iso: string | undefined, bounds: { start: string; end: string }) => {
  const time = Date.parse(iso || "");
  return Number.isFinite(time) && time >= Date.parse(bounds.start) && time < Date.parse(bounds.end);
};
const DAY_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";
const BILAN_MAX_DAYS = 366;
const BILAN_DAILY_DAYS = 62;
/** Pages of 30 sales read for one report: beyond it the report says it is incomplete. */
const BILAN_MAX_PAGES = 400;
const shiftDay = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + by * 86_400_000).toISOString().slice(0, 10);
const receiptDate = (date: Date, timeZone: string) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short", timeZone }).format(date);


// ---- atelier de réparation --------------------------------------------------------------
// Same rule as the rest: the workshop route does the work (rights, stock, cash, receipts,
// checks before repair and before handing back); these helpers only call it in-process.
const REPAIR_CLOSED: RepairStatus[] = ["restitue", "sansReparation", "annule"];
/** Quote accepted, device not handed back yet: money the shop still has to collect. */
const REPAIR_TO_COLLECT: RepairStatus[] = ["accepte", "piece", "commande", "pieceRecue", "reparation", "controle", "pret"];
const REPAIR_STATUSES = Object.keys(repairLabels) as RepairStatus[];
/** Repair files one shop can hold (limit of the workshop route). */
const REPAIR_FILES_MAX = 200;

async function readRepairs(context: ToolContext): Promise<Repair[]> {
  const response = await workshopRoute.GET(new Request(`${context.origin}/api/bej-reparations`));
  const data = await body<{ repairs?: Repair[] }>(response);
  if (!response.ok) throw new ToolError(data.error || NOT_ALLOWED);
  return data.repairs || [];
}
async function writeRepair(context: ToolContext, payload: Record<string, unknown>) {
  const response = await workshopRoute.POST(new Request(`${context.origin}/api/bej-reparations`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }));
  const data = await body<{ repair?: Repair; stock?: { name: string; stock: number } }>(response);
  return { status: response.status, repair: response.ok ? data.repair : undefined, stock: data.stock, error: data.error };
}
/** The file the assistant named, read fresh (its revision is needed to change it). */
async function findRepair(context: ToolContext, id: unknown): Promise<Repair> {
  if (!uuidOK(id)) fail("« dossier_id » doit être l’identifiant donné par atelier_reparations.");
  return (await readRepairs(context)).find((repair) => repair.id === id) ?? fail("Dossier de réparation introuvable. Utilisez atelier_reparations pour trouver le bon identifiant.");
}
const repairView = (repair: Repair) => ({
  id: repair.id, appareil: repair.device, panne: repair.issue, client: repair.customer,
  statut: repairLabels[repair.status], code_statut: repair.status, devis: repair.quote, regle: repair.paid,
  depose_le: repair.created, mis_a_jour: repair.updated, pieces_utilisees: (repair.parts || []).reduce((sum, part) => sum + part.qty, 0),
});
const nextSteps = (repair: Repair) => repairMoves[repair.status].map((status) => ({ code: status, libelle: repairLabels[status] }));
const repairDetail = (repair: Repair) => ({
  ...repairView(repair), ...(repair.category ? { categorie: repair.category } : {}),
  etapes_possibles: nextSteps(repair),
  historique: repair.events.map((event) => ({ date: event.at, statut: repairLabels[event.status], par: event.actor, ...(event.note ? { note: event.note } : {}) })),
  pieces: (repair.parts || []).map((part) => ({ nom: part.name, quantite: part.qty, par: part.actor, date: part.at })),
  ...(repair.sale ? { vente: { id: repair.sale.id, mode_paiement: repair.sale.method, montant: repair.sale.amount, date: repair.sale.at } } : {}),
  // What the customer types on the public tracking page; it only shows the status.
  code_de_suivi: repair.token,
});

// ---- tools ------------------------------------------------------------------------------
type Tool = {
  name: string;
  title: string;
  description: string;
  write: boolean;
  inputSchema: Record<string, unknown>;
  run: (context: ToolContext, args: Args) => Promise<unknown>;
};
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });

const TOOLS: Tool[] = [
  {
    name: "boutique_info", title: "Informations sur la boutique", write: false,
    description: "Nom, pays et devise de la boutique reliée, profil de la personne et ce que cet assistant a le droit de faire. À appeler en premier.",
    inputSchema: object({}),
    async run(context) {
      const state = await readShop(context);
      const allowed = Object.entries(state.permissions).filter(([, value]) => value).map(([key]) => key);
      return {
        boutique: state.snapshot.shop.name, pays: state.snapshot.shop.country, devise: state.snapshot.shop.currency, activite: state.snapshot.shop.activity,
        compte: context.session.user.displayName, profil: roleLabels[state.role], acces_assistant: context.session.scope === "write" ? "lecture et écriture" : "lecture seule",
        droits: allowed, nombre_de_produits: (state.snapshot.products || []).length,
      };
    },
  },
  {
    name: "resume_du_jour", title: "Résumé d’une journée", write: false,
    description: `Ventes, dépenses et versements reçus d’une journée (aujourd’hui par défaut), dans le fuseau horaire de la boutique. Limité aux ${SALES_WINDOW_DAYS} derniers jours.`,
    inputSchema: object({ date: { type: "string", description: "Jour au format AAAA-MM-JJ. Absent : aujourd’hui.", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } }),
    async run(context, args) {
      const state = await readShop(context);
      if (!state.permissions.viewDailyBalance) fail(NOT_ALLOWED);
      const timeZone = shopTimeZone(state.snapshot.shop);
      const today = dayIn(new Date(), timeZone);
      const day = args.date === undefined ? today : typeof args.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? args.date : fail("« date » doit être au format AAAA-MM-JJ.");
      const bounds = dayBounds(day, timeZone);
      if (day > today || Date.parse(bounds.start) < Date.now() - SALES_WINDOW_DAYS * 86_400_000) fail(`Seuls les ${SALES_WINDOW_DAYS} derniers jours sont disponibles ici. Pour une date plus ancienne ou une période, utilisez bilan_periode.`);
      const sales = (state.snapshot.sales || []).filter((sale) => !sale.cancelled && within(sale.createdAt, bounds));
      const expenses = (state.snapshot.expenses || []).filter((expense) => within(expense.createdAt, bounds));
      const byMethod: Record<string, number> = {};
      for (const sale of sales) byMethod[sale.method] = (byMethod[sale.method] || 0) + sale.total;
      const salesTotal = sales.reduce((sum, sale) => sum + sale.total, 0);
      const expensesTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0);
      const repaid = state.permissions.manageCredits
        ? (state.snapshot.credits || []).filter((credit) => !credit.cancelled).reduce((sum, credit) => sum + (credit.payments || []).filter((payment) => within(payment.at, bounds)).reduce((total, payment) => total + (Number(payment.amount) || 0), 0), 0)
        : null;
      const cost = sales.reduce((sum, sale) => sum + sale.items.reduce((total, item) => total + (item.cost ?? 0) * item.qty, 0), 0);
      return {
        jour: day, devise: state.snapshot.shop.currency, nombre_de_ventes: sales.length, total_des_ventes: salesTotal, ventes_par_mode_de_paiement: byMethod,
        total_des_depenses: expensesTotal, nombre_de_depenses: expenses.length,
        ...(repaid === null ? {} : { versements_de_credits_recus: repaid }),
        // Purchase costs are the owner's: other profiles get no profit figure (it would be wrong).
        // Like the app: purchases of goods are not subtracted again (their cost is in `cost`).
        ...(state.permissions.viewSensitiveFinance ? { resultat_estime: Math.round(salesTotal - cost - operatingExpenses(expenses)) } : {}),
      };
    },
  },
  {
    name: "bilan_periode", title: "Bilan sur une période", write: false,
    description: "Bilan de la boutique entre deux dates, en un seul appel : ventes, panier moyen, modes de paiement, meilleurs produits, dépenses par catégorie, versements reçus et activité par jour. Sans dates : les 30 derniers jours. À préférer à ventes_recentes pour toute question sur une semaine, un mois ou plus.",
    inputSchema: object({
      debut: { type: "string", description: "Premier jour, au format AAAA-MM-JJ. Absent : 29 jours avant « fin ».", pattern: DAY_PATTERN },
      fin: { type: "string", description: "Dernier jour inclus, au format AAAA-MM-JJ. Absent : aujourd’hui.", pattern: DAY_PATTERN },
      nombre_de_produits: { type: "integer", minimum: 1, maximum: 50, description: "Taille du classement des produits (10 par défaut)." },
    }),
    async run(context, args) {
      const state = await readShop(context);
      if (!state.permissions.viewDailyBalance) fail(NOT_ALLOWED);
      const timeZone = shopTimeZone(state.snapshot.shop);
      const today = dayIn(new Date(), timeZone);
      const dayArg = (value: unknown, label: string) => value === undefined ? null : typeof value === "string" && new RegExp(DAY_PATTERN).test(value) && Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) ? value : fail(`« ${label} » doit être au format AAAA-MM-JJ.`);
      const last = dayArg(args.fin, "fin") ?? today;
      const first = dayArg(args.debut, "debut") ?? shiftDay(last, -29);
      if (first > last) fail("« debut » doit être avant « fin ».");
      if (last > today) fail("« fin » ne peut pas être dans le futur.");
      const days = Math.round((Date.parse(`${last}T00:00:00.000Z`) - Date.parse(`${first}T00:00:00.000Z`)) / 86_400_000) + 1;
      if (days > BILAN_MAX_DAYS) fail(`Un bilan couvre au plus ${BILAN_MAX_DAYS} jours. Demandez une période plus courte.`);
      const top = Math.min(50, Math.max(1, typeof args.nombre_de_produits === "number" ? Math.floor(args.nombre_de_produits) : 10));
      const bounds = { start: dayBounds(first, timeZone).start, end: dayBounds(last, timeZone).end };
      const showCost = state.permissions.viewSensitiveFinance;

      // The sales history, page by page, down to the first day asked: the shop copy only
      // holds the recent sales, and this is the path the app itself reads older ones by.
      const sales: Receipt[] = [];
      let cancelled = 0, complete = true;
      let cursor = `?before=${encodeURIComponent(bounds.end)}&id=${encodeURIComponent("\uffff")}`;
      for (let page = 0; ; page += 1) {
        if (page >= BILAN_MAX_PAGES) { complete = false; break; }
        const response = await salesRoute.GET(new Request(`${context.origin}/api/sales${cursor}`));
        const data = await body<{ sales?: Receipt[]; next?: { createdAt: string; id: string } | null }>(response);
        if (!response.ok) throw new ToolError(data.error || NOT_ALLOWED);
        let reachedStart = false;
        for (const sale of data.sales || []) {
          if (Date.parse(sale.createdAt || "") < Date.parse(bounds.start)) { reachedStart = true; continue; }
          if (!within(sale.createdAt, bounds)) continue;
          if (sale.cancelled) cancelled += 1; else sales.push(sale);
        }
        if (reachedStart || !data.next) break;
        cursor = `?before=${encodeURIComponent(data.next.createdAt)}&id=${encodeURIComponent(data.next.id)}`;
      }

      const byMethod: Record<string, number> = {};
      const byDay = new Map<string, { ventes: number; total: number; depenses: number }>();
      const dayRow = (day: string) => byDay.get(day) ?? byDay.set(day, { ventes: 0, total: 0, depenses: 0 }).get(day)!;
      const byProduct = new Map<string, { nom: string; quantite: number; chiffre: number; cout: number }>();
      let salesTotal = 0, cost = 0;
      for (const sale of sales) {
        salesTotal += sale.total;
        byMethod[sale.method] = (byMethod[sale.method] || 0) + sale.total;
        const row = dayRow(dayIn(new Date(sale.createdAt || ""), timeZone));
        row.ventes += 1; row.total += sale.total;
        for (const item of sale.items || []) {
          const key = item.productId === undefined ? `nom:${item.name}` : `id:${item.productId}`;
          const product = byProduct.get(key) ?? byProduct.set(key, { nom: item.name, quantite: 0, chiffre: 0, cout: 0 }).get(key)!;
          product.quantite = roundQty(product.quantite + item.qty);
          product.chiffre += lineTotal(item.price, item.qty);
          product.cout += (item.cost ?? 0) * item.qty;
          cost += (item.cost ?? 0) * item.qty;
        }
      }
      const expenses = (state.snapshot.expenses || []).filter((expense) => within(expense.createdAt, bounds));
      const byCategory: Record<string, number> = {};
      let expensesTotal = 0;
      for (const expense of expenses) {
        expensesTotal += expense.amount;
        byCategory[expense.category || "Autre"] = (byCategory[expense.category || "Autre"] || 0) + expense.amount;
        dayRow(dayIn(new Date(expense.createdAt || ""), timeZone)).depenses += expense.amount;
      }
      const repaid = state.permissions.manageCredits
        ? (state.snapshot.credits || []).filter((credit) => !credit.cancelled).reduce((sum, credit) => sum + (credit.payments || []).filter((payment) => within(payment.at, bounds)).reduce((total, payment) => total + (Number(payment.amount) || 0), 0), 0)
        : null;
      const ranking = [...byProduct.values()].sort((a, b) => b.chiffre - a.chiffre);
      const gross = Math.round(salesTotal - cost);
      return {
        periode: { debut: first, fin: last, jours: days }, devise: state.snapshot.shop.currency,
        ...(complete ? {} : { incomplet: `Plus de ${BILAN_MAX_PAGES * 30} ventes sur cette période : seules les plus récentes sont comptées. Demandez une période plus courte.` }),
        ventes: {
          nombre: sales.length, total: salesTotal, panier_moyen: sales.length ? Math.round(salesTotal / sales.length) : 0,
          par_mode_de_paiement: byMethod, ventes_annulees_non_comptees: cancelled,
        },
        produits: {
          nombre_de_produits_vendus: ranking.length,
          meilleurs: ranking.slice(0, top).map((product) => ({ nom: product.nom, quantite: product.quantite, chiffre: product.chiffre, ...(showCost ? { marge: Math.round(product.chiffre - product.cout) } : {}) })),
        },
        depenses: { nombre: expenses.length, total: expensesTotal, hors_achats_de_marchandises: operatingExpenses(expenses), par_categorie: byCategory },
        ...(repaid === null ? {} : { versements_de_credits_recus: repaid }),
        // Same definition as the app's dashboard (gross profit minus expenses other than
        // purchases of goods), and the owner's only (purchase costs).
        ...(showCost ? { cout_des_articles_vendus: Math.round(cost), benefice_brut: gross, taux_de_marge_pourcent: salesTotal > 0 ? Math.round((gross / salesTotal) * 100) : 0, resultat_estime: Math.round(gross - operatingExpenses(expenses)) } : {}),
        // Only the days with something to show, oldest first.
        ...(days <= BILAN_DAILY_DAYS ? { par_jour: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([jour, row]) => ({ jour, ...row })) } : {}),
      };
    },
  },
  {
    name: "lister_produits", title: "Produits et stock", write: false,
    description: "Liste les produits avec leur identifiant, prix de vente, stock et seuil d’alerte. Sert aussi à trouver l’identifiant d’un produit avant une vente ou un ajustement.",
    inputSchema: object({
      recherche: { type: "string", description: "Texte à chercher dans le nom (accents et majuscules ignorés)." },
      seulement_stock_bas: { type: "boolean", description: "Vrai : uniquement les produits au seuil d’alerte ou en dessous." },
      limite: { type: "integer", minimum: 1, maximum: 200, description: "Nombre maximum de produits (50 par défaut)." },
    }),
    async run(context, args) {
      const state = await readShop(context);
      if (!state.permissions.viewStock) fail(NOT_ALLOWED);
      const query = typeof args.recherche === "string" ? normalizeSearch(args.recherche) : "";
      const limit = Math.min(200, Math.max(1, typeof args.limite === "number" ? Math.floor(args.limite) : 50));
      const matching = (state.snapshot.products || []).filter((product) => (!query || normalizeSearch(product.name).includes(query)) && (args.seulement_stock_bas !== true || product.stock <= product.min));
      return { devise: state.snapshot.shop.currency, total: matching.length, produits: matching.slice(0, limit).map((product) => productView(product, state.permissions.viewSensitiveFinance)), ...(matching.length > limit ? { tronque: true } : {}) };
    },
  },
  {
    name: "ventes_recentes", title: "Historique des ventes", write: false,
    description: "Détail des ventes une par une, de la plus récente à la plus ancienne, par pages de 30. Pour la page suivante, renvoyez la valeur « suite » reçue. Pour des totaux sur une période, utilisez plutôt bilan_periode.",
    inputSchema: object({ suite: object({ avant: { type: "string" }, id: { type: "string" } }, ["avant", "id"]) }),
    async run(context, args) {
      const cursor = args.suite && typeof args.suite === "object" ? args.suite as { avant?: unknown; id?: unknown } : null;
      const query = cursor && typeof cursor.avant === "string" && typeof cursor.id === "string" ? `?before=${encodeURIComponent(cursor.avant)}&id=${encodeURIComponent(cursor.id)}` : "";
      const response = await salesRoute.GET(new Request(`${context.origin}/api/sales${query}`));
      const data = await body<{ sales?: Receipt[]; next?: { createdAt: string; id: string } | null }>(response);
      if (!response.ok) throw new ToolError(data.error || NOT_ALLOWED);
      return { ventes: (data.sales || []).map(saleView), ...(data.next ? { suite: { avant: data.next.createdAt, id: data.next.id } } : {}) };
    },
  },
  {
    name: "lister_credits", title: "Crédits clients", write: false,
    description: "Crédits accordés aux clients : montant, déjà payé, reste à payer. Par défaut seulement ceux qui ne sont pas soldés.",
    inputSchema: object({ inclure_soldes: { type: "boolean", description: "Vrai : inclure aussi les crédits entièrement remboursés ou annulés." } }),
    async run(context, args) {
      const state = await readShop(context);
      if (!state.permissions.manageCredits) fail(NOT_ALLOWED);
      const credits = (state.snapshot.credits || []).filter((credit) => args.inclure_soldes === true || (!credit.cancelled && credit.paid < credit.amount));
      const view = credits.slice(0, 200).map((credit) => ({ id: credit.id, client: credit.customer, telephone: credit.phone, montant: credit.amount, deja_paye: credit.paid, reste: Math.max(0, credit.amount - credit.paid), motif: credit.reason, echeance: credit.due, annule: credit.cancelled === true }));
      return { devise: state.snapshot.shop.currency, total_restant_du: view.filter((credit) => !credit.annule).reduce((sum, credit) => sum + credit.reste, 0), credits: view };
    },
  },
  {
    name: "lister_depenses", title: "Dépenses récentes", write: false,
    description: "Dernières dépenses enregistrées dans la boutique, de la plus récente à la plus ancienne.",
    inputSchema: object({ limite: { type: "integer", minimum: 1, maximum: 100, description: "Nombre maximum de dépenses (20 par défaut)." } }),
    async run(context, args) {
      const state = await readShop(context);
      if (!state.permissions.manageExpenses && !state.permissions.viewDailyBalance) fail(NOT_ALLOWED);
      const limit = Math.min(100, Math.max(1, typeof args.limite === "number" ? Math.floor(args.limite) : 20));
      const expenses = [...(state.snapshot.expenses || [])].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, limit);
      return { devise: state.snapshot.shop.currency, depenses: expenses.map((expense) => ({ id: expense.id, libelle: expense.label, categorie: expense.category, montant: expense.amount, date: expense.createdAt })) };
    },
  },
  {
    name: "enregistrer_vente", title: "Enregistrer une vente", write: true,
    description: "Enregistre une vente : le stock diminue, un reçu est créé et la vente entre dans le journal. Une vente ne peut pas être annulée par l’assistant : faites confirmer les articles, les quantités et le mode de paiement par la personne avant d’appeler cet outil.",
    inputSchema: object({
      articles: { type: "array", minItems: 1, maxItems: 50, items: object({
        produit_id: { type: "number", description: "Identifiant donné par lister_produits." },
        quantite: { type: "number", exclusiveMinimum: 0, description: "Nombre entier, sauf pour les produits au kg ou au litre." },
        prix_unitaire: { type: "integer", minimum: 1, description: "Seulement si le prix a été négocié ; sinon le prix du catalogue s’applique." },
      }, ["produit_id", "quantite"]) },
      mode_paiement: { type: "string", enum: ["Espèces", "Mobile money", "Crédit"] },
      client_credit: object({ nom: { type: "string" }, telephone: { type: "string" } }, ["nom"]),
    }, ["articles", "mode_paiement"]),
    async run(context, args) {
      const method = ["Espèces", "Mobile money", "Crédit"].includes(String(args.mode_paiement)) ? String(args.mode_paiement) : fail("« mode_paiement » doit être Espèces, Mobile money ou Crédit.");
      const lines = Array.isArray(args.articles) && args.articles.length >= 1 && args.articles.length <= 50 ? args.articles as Args[] : fail("« articles » doit contenir entre 1 et 50 lignes.");
      const debtor = method === "Crédit" ? args.client_credit as Args | undefined : undefined;
      const customer = method === "Crédit" ? text(debtor?.nom, "client_credit.nom", 80, 2) : "";
      const phone = method === "Crédit" ? optionalText(debtor?.telephone, "client_credit.telephone", 30) : "";
      // Named once: starting again after a conflict must never record the sale twice.
      const saleId = generateReceiptId();
      const qrToken = crypto.randomUUID();
      const creditId = Date.now();
      const createdAt = new Date();
      const { result } = await writeShop(context, (state) => {
        if (!state.permissions.sell) fail("Votre profil dans cette boutique ne permet pas d’enregistrer une vente.");
        if (method === "Crédit" && !state.permissions.manageCredits) fail("Votre profil dans cette boutique ne permet pas de vendre à crédit.");
        const products = state.snapshot.products || [];
        const wanted = new Map<number, { product: Product; qty: number; price: number }>();
        for (const line of lines) {
          const product = findProduct(products, line?.produit_id);
          const qty = quantityOf(line.quantite, `quantité de ${product.name}`, isDivisible(product.unit));
          if (qty <= 0) fail(`La quantité de ${product.name} doit être supérieure à zéro.`);
          const price = line.prix_unitaire === undefined ? product.price : amountOf(line.prix_unitaire, `prix de ${product.name}`);
          const previous = wanted.get(product.id);
          if (previous && previous.price !== price) fail(`${product.name} apparaît deux fois avec deux prix différents.`);
          wanted.set(product.id, { product, qty: roundQty((previous?.qty || 0) + qty), price });
        }
        for (const { product, qty } of wanted.values()) {
          if (qty > product.stock) fail(`Stock insuffisant pour ${product.name} : ${product.stock} ${product.unit} disponible(s), ${qty} demandé(s). Rien n’a été enregistré.`);
        }
        const items: ReceiptItem[] = [...wanted.values()].map(({ product, qty, price }) => ({ productId: product.id, name: product.name, qty, price, cost: product.cost }));
        const total = items.reduce((sum, item) => sum + lineTotal(item.price, item.qty), 0);
        const receipt: Receipt = { id: saleId, qrToken, items, total, method, date: receiptDate(createdAt, shopTimeZone(state.snapshot.shop)), createdAt: createdAt.toISOString() };
        const decrement = Object.fromEntries([...wanted.values()].map(({ product, qty }) => [product.id, qty]));
        const nextProducts = decrementStock(products, decrement);
        const credit: Credit | null = method === "Crédit" ? { id: creditId, customer, phone, amount: total, paid: 0, payments: [], due: "", reason: `Vente ${saleId}`, saleId } : null;
        return {
          next: { ...state.snapshot, products: nextProducts, sales: [receipt, ...(state.snapshot.sales || [])], ...(credit ? { credits: [credit, ...(state.snapshot.credits || [])] } : {}) },
          result: {
            vente: saleId, total, devise: state.snapshot.shop.currency, mode_paiement: method,
            articles: items.map((item) => ({ nom: item.name, quantite: item.qty, prix_unitaire: item.price })),
            stock_restant: nextProducts.filter((product) => wanted.has(product.id)).map((product) => ({ produit: product.name, stock: product.stock, stock_bas: product.stock <= product.min })),
            recu: `${context.origin}/recu/${qrToken}`,
            ...(credit ? { credit: { id: credit.id, client: customer, montant: total } } : {}),
          },
        };
      });
      await journal(context, "sale", `Vente ${saleId}`, result.total, { saleId, method });
      if (method === "Crédit") await journal(context, "credit", `Crédit accordé à ${customer}`, result.total, { saleId });
      return result;
    },
  },
  {
    name: "enregistrer_depense", title: "Enregistrer une dépense", write: true,
    description: "Ajoute une dépense de la boutique (transport, achats, loyer…) datée de maintenant.",
    inputSchema: object({
      libelle: { type: "string", minLength: 2, maxLength: 80 },
      montant: { type: "integer", minimum: 1 },
      categorie: { type: "string", enum: EXPENSE_CATEGORIES, description: "« Autre » par défaut." },
    }, ["libelle", "montant"]),
    async run(context, args) {
      const label = text(args.libelle, "libelle", 80, 2);
      const amount = amountOf(args.montant, "montant");
      const category = args.categorie === undefined ? "Autre" : EXPENSE_CATEGORIES.includes(String(args.categorie)) ? String(args.categorie) : fail(`« categorie » doit être l’une de : ${EXPENSE_CATEGORIES.join(", ")}.`);
      const createdAt = new Date().toISOString();
      let expenseId = Date.parse(createdAt);
      const { result } = await writeShop(context, (state) => {
        if (!state.permissions.manageExpenses) fail("Votre profil dans cette boutique ne permet pas d’enregistrer une dépense.");
        const expenses = state.snapshot.expenses || [];
        while (expenses.some((expense) => expense.id === expenseId)) expenseId += 1;
        return { next: { ...state.snapshot, expenses: [{ id: expenseId, label, category, amount, createdAt }, ...expenses] }, result: { depense: expenseId, libelle: label, categorie: category, montant: amount, devise: state.snapshot.shop.currency } };
      });
      await journal(context, "expense", label, amount, { category, expenseId });
      return result;
    },
  },
  {
    name: "ajuster_stock", title: "Ajuster le stock d’un produit", write: true,
    description: "Corrige la quantité en stock d’un produit (livraison reçue, casse, erreur de comptage). Donnez soit la nouvelle quantité, soit la variation, et toujours le motif : il est inscrit au journal de la boutique.",
    inputSchema: object({
      produit_id: { type: "number" },
      nouvelle_quantite: { type: "number", minimum: 0, description: "Quantité réellement en stock après correction." },
      variation: { type: "number", description: "Ou : quantité à ajouter (positive) ou à retirer (négative)." },
      motif: { type: "string", minLength: 5, maxLength: 200 },
    }, ["produit_id", "motif"]),
    async run(context, args) {
      const reason = text(args.motif, "motif", 200, 5);
      if ((args.nouvelle_quantite === undefined) === (args.variation === undefined)) fail("Donnez soit « nouvelle_quantite », soit « variation », pas les deux.");
      const acting = actingIdentity();
      if (acting) acting.note = reason;
      let wanted = 0;
      const { result, corrected } = await writeShop(context, (state) => {
        if (!state.permissions.adjustStock) fail("Votre profil dans cette boutique ne permet pas d’ajuster le stock.");
        const products = state.snapshot.products || [];
        const product = findProduct(products, args.produit_id);
        const divisible = isDivisible(product.unit);
        const after = args.nouvelle_quantite !== undefined
          ? quantityOf(args.nouvelle_quantite, "nouvelle_quantite", divisible)
          : roundQty(product.stock + quantityOf(Math.abs(Number(args.variation)), "variation", divisible) * Math.sign(Number(args.variation)));
        if (after < 0) fail(`Le stock de ${product.name} ne peut pas devenir négatif (stock actuel : ${product.stock}).`);
        if (after === product.stock) fail(`Le stock de ${product.name} est déjà de ${product.stock}.`);
        wanted = after;
        return { next: { ...state.snapshot, products: products.map((item) => item.id === product.id ? { ...item, stock: after } : item) }, result: { produit: product.name, unite: product.unit, stock_avant: product.stock, stock_apres: after, motif: reason } };
      });
      // The cashier profile may only correct by 10 units: beyond that the server keeps the
      // stock as it was and says which product it left alone.
      if (corrected.length) {
        const actual = findProduct((await readShop(context)).snapshot.products || [], args.produit_id).stock;
        if (actual !== wanted) fail(`Correction refusée : le profil Caisse ne peut corriger un stock que de 10 unités au plus. Le stock de ${result.produit} reste à ${actual}.`);
      }
      return result;
    },
  },
  {
    name: "creer_produit", title: "Créer un produit", write: true,
    description: "Ajoute un produit au catalogue de la boutique, avec son QR. Vérifiez d’abord avec lister_produits qu’il n’existe pas déjà.",
    inputSchema: object({
      nom: { type: "string", minLength: 2, maxLength: 80 },
      prix_vente: { type: "integer", minimum: 1 },
      prix_achat: { type: "integer", minimum: 0, description: "Réservé au propriétaire de la boutique." },
      stock: { type: "number", minimum: 0, description: "Quantité de départ (0 par défaut)." },
      seuil_alerte: { type: "number", minimum: 0, description: "En dessous de ce stock, le produit est signalé." },
      unite: { type: "string", enum: PRODUCT_UNITS, description: "« pièce » par défaut." },
    }, ["nom", "prix_vente"]),
    async run(context, args) {
      const name = text(args.nom, "nom", 80, 2);
      const price = amountOf(args.prix_vente, "prix_vente");
      const unit = args.unite === undefined ? "pièce" : PRODUCT_UNITS.includes(String(args.unite)) ? String(args.unite) : fail(`« unite » doit être l’une de : ${PRODUCT_UNITS.join(", ")}.`);
      const stock = args.stock === undefined ? 0 : quantityOf(args.stock, "stock", isDivisible(unit));
      const min = args.seuil_alerte === undefined ? Math.max(1, Math.ceil(stock * 0.2)) : quantityOf(args.seuil_alerte, "seuil_alerte", isDivisible(unit));
      const cost = args.prix_achat === undefined ? 0 : amountOf(args.prix_achat, "prix_achat", 0);
      let id = Date.now();
      const qrId = crypto.randomUUID();
      const acting = actingIdentity();
      if (acting) acting.note = name;
      const { result } = await writeShop(context, (state) => {
        if (!state.permissions.manageCatalog) fail("Votre profil dans cette boutique ne permet pas de créer un produit.");
        if (args.prix_achat !== undefined && !state.permissions.viewSensitiveFinance) fail("Seul le propriétaire de la boutique peut enregistrer un prix d’achat.");
        const products = state.snapshot.products || [];
        if (products.some((product) => normalizeSearch(product.name) === normalizeSearch(name))) fail(`Un produit nommé « ${name} » existe déjà. Utilisez modifier_produit ou ajuster_stock.`);
        while (products.some((product) => product.id === id)) id += 1;
        const product: Product = { id, name, emoji: "📦", price, cost, stock, min, unit, qrId };
        return { next: { ...state.snapshot, products: [...products, product] }, result: productView(product, state.permissions.viewSensitiveFinance) };
      });
      return result;
    },
  },
  {
    name: "modifier_produit", title: "Modifier un produit", write: true,
    description: "Change le nom, le prix de vente, le seuil d’alerte ou l’unité d’un produit. Le stock se corrige avec ajuster_stock. Ne supprime jamais de produit.",
    inputSchema: object({
      produit_id: { type: "number" },
      nom: { type: "string", minLength: 2, maxLength: 80 },
      prix_vente: { type: "integer", minimum: 1 },
      prix_achat: { type: "integer", minimum: 0, description: "Réservé au propriétaire de la boutique." },
      seuil_alerte: { type: "number", minimum: 0 },
      unite: { type: "string", enum: PRODUCT_UNITS },
    }, ["produit_id"]),
    async run(context, args) {
      const changes: Partial<Product> = {};
      if (args.nom !== undefined) changes.name = text(args.nom, "nom", 80, 2);
      if (args.prix_vente !== undefined) changes.price = amountOf(args.prix_vente, "prix_vente");
      if (args.prix_achat !== undefined) changes.cost = amountOf(args.prix_achat, "prix_achat", 0);
      if (args.unite !== undefined) changes.unit = PRODUCT_UNITS.includes(String(args.unite)) ? String(args.unite) : fail(`« unite » doit être l’une de : ${PRODUCT_UNITS.join(", ")}.`);
      if (args.seuil_alerte !== undefined) changes.min = quantityOf(args.seuil_alerte, "seuil_alerte", true);
      if (!Object.keys(changes).length) fail("Indiquez au moins un élément à modifier : nom, prix_vente, prix_achat, seuil_alerte ou unite.");
      const { result } = await writeShop(context, (state) => {
        if (!state.permissions.manageCatalog) fail("Votre profil dans cette boutique ne permet pas de modifier un produit.");
        if (changes.cost !== undefined && !state.permissions.viewSensitiveFinance) fail("Seul le propriétaire de la boutique peut modifier un prix d’achat.");
        const products = state.snapshot.products || [];
        const product = findProduct(products, args.produit_id);
        if (changes.name && products.some((other) => other.id !== product.id && normalizeSearch(other.name) === normalizeSearch(changes.name!))) fail(`Un autre produit s’appelle déjà « ${changes.name} ».`);
        const updated = { ...product, ...changes };
        return { next: { ...state.snapshot, products: products.map((item) => item.id === product.id ? updated : item) }, result: { avant: productView(product, state.permissions.viewSensitiveFinance), apres: productView(updated, state.permissions.viewSensitiveFinance) } };
      });
      return result;
    },
  },
  {
    name: "enregistrer_versement", title: "Enregistrer un versement sur un crédit", write: true,
    description: "Enregistre ce qu’un client vient de rembourser sur son crédit. Le montant ne peut pas dépasser ce qu’il reste à payer.",
    inputSchema: object({ credit_id: { type: "number", description: "Identifiant donné par lister_credits." }, montant: { type: "integer", minimum: 1 } }, ["credit_id", "montant"]),
    async run(context, args) {
      const amount = amountOf(args.montant, "montant");
      const paymentId = crypto.randomUUID();
      const at = new Date().toISOString();
      const { result } = await writeShop(context, (state) => {
        if (!state.permissions.manageCredits) fail("Votre profil dans cette boutique ne permet pas de gérer les crédits clients.");
        const credits = state.snapshot.credits || [];
        const credit = credits.find((item) => item.id === args.credit_id) ?? fail(`Crédit inconnu (identifiant ${String(args.credit_id)}). Utilisez lister_credits.`);
        if (credit.cancelled) fail("Ce crédit a été fermé : sa vente a été annulée.");
        const remaining = credit.amount - credit.paid;
        if (remaining <= 0) fail(`Le crédit de ${credit.customer} est déjà entièrement remboursé.`);
        if (amount > remaining) fail(`${credit.customer} ne doit plus que ${remaining} ${state.snapshot.shop.currency}. Rien n’a été enregistré.`);
        const paid = addPayment(credit, amount, paymentId, at);
        return { next: { ...state.snapshot, credits: credits.map((item) => item.id === credit.id ? paid : item) }, result: { client: credit.customer, versement: amount, deja_paye: paid.paid, reste: Math.max(0, paid.amount - paid.paid), devise: state.snapshot.shop.currency, creditId: credit.id } };
      });
      await journal(context, "payment", `Versement de ${result.client}`, amount, { creditId: result.creditId });
      return { client: result.client, versement: result.versement, deja_paye: result.deja_paye, reste: result.reste, devise: result.devise };
    },
  },
  {
    name: "atelier_reparations", title: "Atelier : dossiers de réparation", write: false,
    description: "Pour les boutiques avec atelier de réparation : liste les dossiers (appareil, panne, client, statut, devis) avec un résumé de l’atelier (en cours, prêts au retrait, devis en attente, montant à encaisser). Par défaut seulement les dossiers en cours.",
    inputSchema: object({
      statut: { type: "string", enum: ["en_cours", "termines", "tous", ...REPAIR_STATUSES], description: "« en_cours » (défaut), « termines », « tous », ou un statut précis : " + REPAIR_STATUSES.map((status) => `${status} = ${repairLabels[status]}`).join(", ") + "." },
      recherche: { type: "string", description: "Texte à chercher dans l’appareil, la panne ou le client (accents et majuscules ignorés)." },
      limite: { type: "integer", minimum: 1, maximum: 100, description: "Nombre maximum de dossiers (30 par défaut)." },
    }),
    async run(context, args) {
      const repairs = await readRepairs(context);
      const wanted = args.statut === undefined ? "en_cours" : typeof args.statut === "string" && (["en_cours", "termines", "tous"].includes(args.statut) || args.statut in repairLabels) ? args.statut : fail("« statut » inconnu. Valeurs : en_cours, termines, tous, ou " + REPAIR_STATUSES.join(", ") + ".");
      const query = typeof args.recherche === "string" ? normalizeSearch(args.recherche) : "";
      const limit = Math.min(100, Math.max(1, typeof args.limite === "number" ? Math.floor(args.limite) : 30));
      const open = repairs.filter((repair) => !REPAIR_CLOSED.includes(repair.status));
      const matching = repairs.filter((repair) =>
        (wanted === "tous" || (wanted === "en_cours" ? !REPAIR_CLOSED.includes(repair.status) : wanted === "termines" ? REPAIR_CLOSED.includes(repair.status) : repair.status === wanted))
        && (!query || normalizeSearch(`${repair.device} ${repair.issue} ${repair.customer}`).includes(query)));
      const byStatus: Record<string, number> = {};
      for (const repair of repairs) byStatus[repairLabels[repair.status]] = (byStatus[repairLabels[repair.status]] || 0) + 1;
      const state = await readShop(context);
      return {
        devise: state.snapshot.shop.currency,
        resume: {
          dossiers_en_cours: open.length, prets_au_retrait: open.filter((repair) => repair.status === "pret").length,
          devis_en_attente_de_reponse: open.filter((repair) => repair.status === "devis").length,
          a_encaisser_a_la_restitution: open.filter((repair) => REPAIR_TO_COLLECT.includes(repair.status)).reduce((sum, repair) => sum + (repair.quote || 0), 0),
          deja_encaisse: repairs.reduce((sum, repair) => sum + (repair.sale?.amount || 0), 0),
          par_statut: byStatus, nombre_total_de_dossiers: repairs.length,
          ...(repairs.length >= REPAIR_FILES_MAX * 0.9 ? { alerte: `L’atelier garde au plus ${REPAIR_FILES_MAX} dossiers : il en contient ${repairs.length}. Au-delà, les nouveaux dépôts sont refusés.` } : {}),
        },
        total: matching.length, dossiers: matching.slice(0, limit).map(repairView), ...(matching.length > limit ? { tronque: true } : {}),
      };
    },
  },
  {
    name: "atelier_dossier", title: "Atelier : détail d’un dossier", write: false,
    description: "Détail d’un dossier de réparation : historique des étapes avec leurs notes, pièces sorties du stock, encaissement, étapes possibles ensuite et code de suivi à donner au client.",
    inputSchema: object({ dossier_id: { type: "string", description: "Identifiant donné par atelier_reparations." } }, ["dossier_id"]),
    async run(context, args) {
      return repairDetail(await findRepair(context, args.dossier_id));
    },
  },
  {
    name: "atelier_deposer_appareil", title: "Atelier : enregistrer un dépôt", write: true,
    description: "Ouvre un dossier de réparation pour un appareil déposé par un client. Renvoie le code de suivi à remettre au client. Les contrôles de réception se font ensuite dans l’application.",
    inputSchema: object({
      appareil: { type: "string", description: "Marque et modèle, par exemple « Tecno Spark 10 »." },
      panne: { type: "string", description: "Panne décrite par le client et état de l’appareil au dépôt." },
      client: { type: "string", description: "Nom ou référence du client." },
      categorie: { type: "string", enum: ["mobile", "ordinateur"] },
    }, ["appareil", "panne", "client"]),
    async run(context, args) {
      const payload = {
        action: "depot", id: crypto.randomUUID(), device: text(args.appareil, "appareil", 100, 2), issue: text(args.panne, "panne", 300, 3),
        customer: text(args.client, "client", 100, 2), reference: "",
        ...(args.categorie === undefined ? {} : { category: args.categorie === "mobile" || args.categorie === "ordinateur" ? args.categorie : fail("« categorie » doit être mobile ou ordinateur.") }),
      };
      const saved = await writeRepair(context, payload);
      if (!saved.repair) throw new ToolError(saved.error || "Le dépôt n’a pas été enregistré.");
      return { ...repairView(saved.repair), etapes_possibles: nextSteps(saved.repair), code_de_suivi: saved.repair.token, page_de_suivi: `${context.origin}/suivi` };
    },
  },
  {
    name: "atelier_changer_statut", title: "Atelier : faire avancer un dossier", write: true,
    description: "Fait passer un dossier de réparation à l’étape suivante (diagnostic, devis, accord du client, pièce, réparation, contrôle, prêt, restitution…). Les étapes permises sont données par atelier_dossier. Le devis demande « montant ». La restitution demande « montant » égal au devis et « mode_paiement » : elle encaisse et crée une vente, qui ne peut pas être annulée par l’assistant. Certaines étapes exigent une note (refus, non réparable, annulation, pièce commandée ou reçue).",
    inputSchema: object({
      dossier_id: { type: "string", description: "Identifiant donné par atelier_reparations." },
      statut: { type: "string", enum: REPAIR_STATUSES, description: "Étape visée (code)." },
      note: { type: "string", description: "Motif ou précision, 220 caractères au plus." },
      montant: { type: "integer", minimum: 0, description: "Montant du devis (étape devis) ou du règlement (étape restitue)." },
      mode_paiement: { type: "string", enum: [...REPAIR_PAYMENT_METHODS], description: "Pour la restitution contre règlement." },
    }, ["dossier_id", "statut"]),
    async run(context, args) {
      const target = typeof args.statut === "string" && args.statut in repairLabels ? args.statut as RepairStatus : fail("« statut » inconnu. Valeurs : " + REPAIR_STATUSES.join(", ") + ".");
      const note = optionalText(args.note, "note", 220);
      const amount = args.montant === undefined ? undefined : amountOf(args.montant, "montant", 0);
      // Named once: trying again after a conflict must never apply the step twice.
      const command = crypto.randomUUID();
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const repair = await findRepair(context, args.dossier_id);
        if (repair.events.some((event) => event.command === command)) return { ...repairView(repair), etapes_possibles: nextSteps(repair) };
        if (!repairMoves[repair.status].includes(target)) {
          const allowed = nextSteps(repair).map((step) => `${step.code} (${step.libelle})`).join(", ");
          fail(`Ce dossier est à l’étape « ${repairLabels[repair.status]} ». ${allowed ? `Étapes possibles : ${allowed}.` : "Il est clos : aucune étape n’est possible."}`);
        }
        const saved = await writeRepair(context, { action: "statut", id: repair.id, command, rev: repair.rev, status: target, note, ...(amount === undefined ? {} : { amount }), ...(args.mode_paiement === undefined ? {} : { method: args.mode_paiement }) });
        if (saved.status === 409 && /a changé/.test(saved.error || "")) continue;
        if (!saved.repair) throw new ToolError(`${saved.error || "L’étape n’a pas été enregistrée."} Rien n’a été modifié.`);
        if (saved.repair.sale) await journal(context, "sale", `Vente ${saved.repair.sale.id}`, saved.repair.sale.amount, { saleId: saved.repair.sale.id, method: saved.repair.sale.method, repairId: saved.repair.id });
        return {
          ...repairView(saved.repair), etapes_possibles: nextSteps(saved.repair),
          ...(saved.repair.sale ? { vente: { id: saved.repair.sale.id, mode_paiement: saved.repair.sale.method, montant: saved.repair.sale.amount } } : {}),
        };
      }
      throw new ToolError("Ce dossier est modifié au même moment sur un autre appareil. Rien n’a été enregistré : réessayez dans un instant.");
    },
  },
  {
    name: "atelier_utiliser_piece", title: "Atelier : sortir une pièce du stock", write: true,
    description: "Sort une pièce du stock de la boutique pour une réparation : le stock diminue et la pièce est inscrite au dossier. Possible une fois le devis accepté et avant la restitution. L’identifiant du produit vient de lister_produits.",
    inputSchema: object({
      dossier_id: { type: "string", description: "Identifiant donné par atelier_reparations." },
      produit_id: { type: "number", description: "Identifiant donné par lister_produits." },
      quantite: { type: "integer", minimum: 1, maximum: 20, description: "1 par défaut." },
    }, ["dossier_id", "produit_id"]),
    async run(context, args) {
      const quantity = args.quantite === undefined ? 1 : typeof args.quantite === "number" && Number.isInteger(args.quantite) && args.quantite >= 1 && args.quantite <= 20 ? args.quantite : fail("« quantite » doit être un nombre entier de 1 à 20.");
      if (typeof args.produit_id !== "number") fail("« produit_id » doit être l’identifiant donné par lister_produits.");
      const command = crypto.randomUUID();
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const repair = await findRepair(context, args.dossier_id);
        if (!PART_STATUSES.includes(repair.status)) fail(`Ce dossier est à l’étape « ${repairLabels[repair.status]} ». Une pièce se sort du stock une fois le devis accepté, avant la restitution.`);
        const saved = await writeRepair(context, { action: "piece", id: repair.id, command, rev: repair.rev, productId: args.produit_id, qty: quantity });
        if (saved.status === 409 && /a changé/.test(saved.error || "")) continue;
        if (!saved.repair) throw new ToolError(`${saved.error || "La pièce n’a pas été enregistrée."} Rien n’a été modifié.`);
        const part = (saved.repair.parts || []).find((item) => item.command === command);
        return { dossier: saved.repair.id, appareil: saved.repair.device, piece: part?.name, quantite: part?.qty, ...(saved.stock ? { stock_restant: saved.stock.stock } : {}) };
      }
      throw new ToolError("Ce dossier est modifié au même moment sur un autre appareil. Rien n’a été enregistré : réessayez dans un instant.");
    },
  },
];

/** Tools shown to this connection: a "lecture seule" connection never sees the write tools. */
export const toolsFor = (scope: AssistantSession["scope"]) => TOOLS.filter((tool) => !tool.write || scope === "write").map((tool) => ({
  name: tool.name, title: tool.title, description: tool.description, inputSchema: tool.inputSchema,
  annotations: { title: tool.title, readOnlyHint: !tool.write, destructiveHint: false, idempotentHint: !tool.write, openWorldHint: false },
}));

export const hasTool = (name: unknown) => TOOLS.some((tool) => tool.name === name);

/** Runs one tool. Refusals come back as readable text for the assistant, never as a crash. */
export async function callTool(context: ToolContext, name: string, args: Args): Promise<{ ok: true; value: unknown } | { ok: false; message: string }> {
  const tool = TOOLS.find((candidate) => candidate.name === name)!;
  if (tool.write && context.session.scope !== "write") return { ok: false, message: "Cet assistant est relié en lecture seule. Pour lui permettre d’enregistrer, reliez-le de nouveau en choisissant « Lecture et écriture »." };
  try {
    return { ok: true, value: await tool.run(context, args) };
  } catch (error) {
    if (error instanceof ToolError) return { ok: false, message: error.message };
    console.error("assistant tool failed", name, error instanceof Error ? error.message : error);
    return { ok: false, message: "BARAFOR n’a pas pu traiter cette demande. Rien n’est garanti enregistré : vérifiez dans l’application avant de réessayer." };
  }
}
