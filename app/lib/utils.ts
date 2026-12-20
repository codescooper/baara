import type { Credit, Expense, Product, Receipt, ReceiptItem } from "../types";

export const money = (value: number, currency = "FCFA") =>
  `${new Intl.NumberFormat("fr-FR").format(value)} ${currency}`;

// Two tills can sell in the same millisecond: a random suffix keeps both sales (AUDIT P1-5).
export const generateReceiptId = () =>
  `BA-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

export const generateEventReference = () =>
  `BR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

export const formatDate = (date: Date = new Date()) =>
  new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  }).format(date);

export const formatFullDate = (date: Date = new Date()) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" }).format(date);

export const formatEventDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`));

/** Calculate real profit using product cost data */
export const calculateSalesCost = (
  sales: { items: ReceiptItem[]; cancelled?: boolean }[]
): number => Math.round(sales
  .filter((sale) => !sale.cancelled)
  .reduce(
    (sum, sale) => sum + sale.items.reduce(
      (itemSum, item) => itemSum + (item.cost ?? 0) * item.qty,
      0,
    ),
    0,
  ));

/** Buying goods to resell. Their cost is already counted, sale by sale, as the purchase
 * cost of what was sold: counting the purchase again as an expense would subtract the
 * same money twice from the result. */
export const STOCK_PURCHASE_CATEGORY = "Achats";

/** Expenses that weigh on the result: everything except purchases of goods to resell. */
export const operatingExpenses = (expenses: { amount: number; category?: string }[]) =>
  expenses.reduce((sum, expense) => sum + (expense.category === STOCK_PURCHASE_CATEGORY ? 0 : expense.amount), 0);

export const calculateProfit = (
  sales: { total: number; items: ReceiptItem[]; cancelled?: boolean }[],
  expenses: { amount: number; category?: string }[]
): number => {
  const totalRevenue = sales
    .filter((s) => !s.cancelled)
    .reduce((sum, s) => sum + s.total, 0);

  const totalCost = calculateSalesCost(sales);

  return Math.round(totalRevenue - totalCost - operatingExpenses(expenses));
};

/** Calculate sales count (non-cancelled) */
export const countSales = (sales: { cancelled?: boolean }[]) =>
  sales.filter((s) => !s.cancelled).length;

/** Calculate average basket size */
export const averageBasket = (sales: { total: number; cancelled?: boolean }[]) => {
  const active = sales.filter((s) => !s.cancelled);
  if (!active.length) return 0;
  return Math.round(active.reduce((sum, s) => sum + s.total, 0) / active.length);
};

/** Get today's date key for filtering */
export const localDateKey = (date: Date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const isToday = (createdAt?: string, now: Date = new Date()) => {
  if (!createdAt) return false;
  const date = new Date(createdAt);
  return !Number.isNaN(date.getTime()) && localDateKey(date) === localDateKey(now);
};

export const todaysSales = (sales: Receipt[], now: Date = new Date()) =>
  sales.filter((sale) => isToday(sale.createdAt, now));

/** Credit repayments received today (AUDIT P1-12): dated payments only, cancelled debts aside. */
export const todaysRepayments = (credits: Credit[], now: Date = new Date()) =>
  credits.filter((credit) => !credit.cancelled).reduce((sum, credit) =>
    sum + (credit.payments || []).filter((payment) => isToday(payment.at, now)).reduce((total, payment) => total + (Number(payment.amount) || 0), 0), 0);

export const todaysExpenses = (expenses: Expense[], now: Date = new Date()) =>
  expenses.filter((expense) => isToday(expense.createdAt, now));

/** Units sold by weight or volume (AUDIT P1-12): 1,5 kg or 0,75 litre, to the gram / millilitre. */
export const DIVISIBLE_UNITS = ["kg", "litre"];
export const isDivisible = (unit?: string) => DIVISIBLE_UNITS.includes((unit || "").trim().toLowerCase());
export const roundQty = (value: number) => Math.round(value * 1000) / 1000;

export const clampCartQuantity = (quantity: number, stock: number, divisible = false) =>
  Math.min(Math.max(0, divisible ? roundQty(quantity) : Math.floor(quantity)), Math.max(0, stock));

/** A line's amount in whole currency units, also for 1,5 kg at 1 250 the kilo. */
export const lineTotal = (price: number, qty: number) => Math.round(price * qty);

export const decrementStock = (
  products: Product[],
  decrement: Record<number, number>
) =>
  products.map((product) =>
    decrement[product.id]
      ? { ...product, stock: Math.max(0, roundQty(product.stock - decrement[product.id])) }
      : product
  );

export const restoreSaleStock = (products: Product[], sale: Receipt) =>
  products.map((product) => {
    const sold = sale.items.find((item) =>
      item.productId !== undefined
        ? item.productId === product.id
        : item.name === product.name
    );
    return sold ? { ...product, stock: roundQty(product.stock + sold.qty) } : product;
  });

export const normalizeSearch = (s: string) =>
  s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const speakSummary = (
  sales: number,
  expenses: number,
  profit: number,
  currency = "FCFA"
) => {
  const text = `Aujourd'hui, vous avez vendu ${sales} ${currency}. Vos dépenses sont de ${expenses} ${currency}. Votre résultat estimé est de ${profit} ${currency}.`;
  if ("speechSynthesis" in window)
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
};

export const EVENT_LABELS: Record<string, string> = {
  sale: "Vente",
  expense: "Dépense",
  expense_update: "Dépense modifiée",
  expense_delete: "Dépense supprimée",
  credit: "Crédit",
  payment: "Versement",
  cancellation: "Annulation",
  closure: "Clôture",
  restore: "Restauration",
  stock: "Stock",
  catalog: "Catalogue",
  qr: "QR code",
  qr_print: "Impression QR",
  team: "Équipe",
  access: "Accès",
};

export const EXPENSE_CATEGORIES = [
  "Transport",
  "Achats",
  "Loyer",
  "Électricité",
  "Entretien",
  "Salaire",
  "Autre",
];

export const PRODUCT_UNITS = ["pièce", "panier", "kg", "litre", "carton", "sac", "lot"];

export const PAYMENT_METHODS = ["Espèces", "Mobile money", "Virement", "QR Code"];
