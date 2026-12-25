export type View = "accueil" | "caisse" | "stock" | "qr" | "partage" | "depenses" | "credit" | "journal" | "outils" | "equipe" | "aide" | "pilotage" | "ecosysteme" | "langues" | "atelier" | "bilan" | "reglages";

export type ShopRole = "owner" | "manager" | "cashier" | "stock" | "seller" | "reception" | "technician";

export type ShopPermissions = {
  viewSensitiveFinance: boolean;
  viewDailyBalance: boolean;
  manageTeam: boolean;
  sell: boolean;
  viewStock: boolean;
  adjustStock: boolean;
  manageCatalog: boolean;
  manageQr: boolean;
  manageRepairs: boolean;
  manageExpenses: boolean;
  manageCredits: boolean;
  closeDay: boolean;
  cancelSales: boolean;
  manageShare: boolean;
  manageSubscription: boolean;
  backupRestore: boolean;
};

export type Product = {
  id: number;
  name: string;
  emoji: string;
  imageUrl?: string;
  price: number;
  cost: number;
  stock: number;
  min: number;
  unit: string;
  qrId?: string;
};

export type Cart = Record<number, number>;

export type Expense = {
  id: number;
  label: string;
  category: string;
  amount: number;
  createdAt?: string;
};

export type Credit = {
  id: number;
  customer: string;
  phone: string;
  amount: number;
  paid: number;
  due: string;
  reason: string;
  /** Sale that created this debt (sale on credit): cancelling the sale closes it. */
  saleId?: string;
  /** Each repayment kept apart, so two identical payments on two phones both count. */
  payments?: CreditPayment[];
  /** Closed because its sale was cancelled; `amount` then equals what had been paid. */
  cancelled?: boolean;
};

export type CreditPayment = { id: string; amount: number; at: string };

export type ReceiptItem = {
  productId?: number;
  name: string;
  qty: number;
  price: number;
  cost?: number;
  /** Catalogue price when the seller sold at another (negotiated) price; set by the server. */
  listPrice?: number;
};

export type Receipt = {
  id: string;
  qrToken?: string;
  items: ReceiptItem[];
  total: number;
  method: string;
  date: string;
  createdAt?: string;
  cancelled?: boolean;
};

export type Shop = {
  name: string;
  country: string;
  currency: string;
  language: string;
  activity: string;
};

export type JournalEvent = {
  id: number | string;
  event_type:
    | "sale"
    | "expense"
    | "expense_update"
    | "expense_delete"
    | "credit"
    | "payment"
    | "cancellation"
    | "closure"
    | "restore"
    | "stock"
    | "catalog"
    | "qr"
    | "qr_print"
    | "team"
    | "access";
  label: string;
  amount: number;
  reference: string;
  created_at: string;
  metadata?: {
    actorEmail?: string;
    actorName?: string;
    actorRole?: string;
    /** Name of the AI assistant that recorded this operation for the actor (MCP). */
    assistant?: string;
    method?: string;
    purchaseCost?: number | null;
    saleAmount?: number;
    grossProfit?: number | null;
    detail?: string;
    expenseOccurredOn?: string;
    expenseRecordedAt?: string;
    expenseCurrency?: string;
    saleUnconfirmed?: boolean;
  };
};

export type PilotFeedback = {
  id: number;
  owner_email: string;
  category: string;
  message: string;
  status: "new" | "reviewing" | "resolved";
  response?: string | null;
  created_at: string;
  updated_at?: string;
};

export type SyncState = "local" | "syncing" | "synced" | "error" | "conflict";

export type BackupData = {
  format: string;
  version: number;
  exportedAt: string;
  shop?: Shop;
  products?: Product[];
  expenses?: Expense[];
  sales?: Receipt[];
  credits?: Credit[];
};
