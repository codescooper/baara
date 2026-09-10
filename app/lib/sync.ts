import type { Shop, Product, Expense, Receipt, Credit, ShopPermissions, ShopRole } from "../types";
import { readApiJson } from "./http";

export type AppState = {
  shop: Shop | null;
  products: Product[];
  expenses: Expense[];
  sales: Receipt[];
  credits: Credit[];
};

const STORAGE_PREFIX = "baara-data:";

export const loadLocal = (key: string): AppState | null => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const saveLocal = (key: string, state: AppState): void => {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(state));
  } catch {
    // Storage full — silently fail
  }
};

export const fetchSnapshot = async (): Promise<{
  user: { email: string; name: string; provider: "chatgpt" | "local"; isAdmin: boolean; role: ShopRole; permissions: ShopPermissions };
  snapshot: AppState | null;
  updatedAt: string | null;
}> => {
  const response = await fetch("/api/sync");
  const cloud = await readApiJson<{ user?: { email?: string; name?: string; provider?: string; isAdmin?: boolean; role?: ShopRole; permissions?: ShopPermissions }; snapshot?: AppState | null }>(response, "Impossible de récupérer vos données. Vérifiez votre connexion.");
  const ownerPermissions: ShopPermissions = { viewSensitiveFinance: true, viewDailyBalance: true, manageTeam: true, sell: true, manageStock: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: true, manageSubscription: true, backupRestore: true };
  return {
    user: {
      email: cloud.user?.email || "compte",
      name: cloud.user?.name || cloud.user?.email || "Compte Barafor",
      provider: cloud.user?.provider === "local" ? "local" : "chatgpt",
      isAdmin: cloud.user?.isAdmin === true,
      role: cloud.user?.role || "owner",
      permissions: cloud.user?.permissions || ownerPermissions,
    },
    snapshot: cloud.snapshot || null,
    updatedAt: typeof (cloud as { updatedAt?: unknown }).updatedAt === "string" ? (cloud as { updatedAt: string }).updatedAt : null,
  };
};

export const pushSnapshot = async (state: AppState, expectedVersion: string | null): Promise<string> => {
  const response = await fetch("/api/sync", {
    method: "PUT",
    headers: { "content-type": "application/json", ...(expectedVersion ? { "x-barafor-version": expectedVersion } : {}) },
    body: JSON.stringify(state),
  });
  const data = await readApiJson<{ ok?: boolean; updatedAt?: string }>(response, "La sauvegarde en ligne a échoué. Vos données restent sur cet appareil.");
  return data.updatedAt || expectedVersion || "";
};

export const publishReceipt = async (receipt: Receipt, shop: Shop): Promise<void> => {
  const response = await fetch("/api/receipts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ receipt, shop }),
  });
  await readApiJson<{ ok?: boolean }>(response, "Le reçu sera publié à la prochaine synchronisation.");
};

export const recordEvent = async (
  eventType: string,
  label: string,
  amount: number,
  metadata: object = {},
  ownerKey = ""
): Promise<string | null> => {
  try {
    const response = await fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventType, label, amount, metadata }),
    });
    const data = await readApiJson<{ reference?: string }>(response);
    return data.reference || null;
  } catch {
    // Store in offline queue
    if (ownerKey) queueOfflineEvent(ownerKey, { eventType, label, amount, metadata });
    return null;
  }
};

type OfflineEvent = {
  eventType: string;
  label: string;
  amount: number;
  metadata: object;
  timestamp: number;
};

const offlineQueueKey = (ownerKey: string) => `baara-offline-queue:${ownerKey}`;

export const queueOfflineEvent = (
  ownerKey: string,
  event: Omit<OfflineEvent, "timestamp">
) => {
  try {
    const key = offlineQueueKey(ownerKey);
    const raw = localStorage.getItem(key);
    const queue: OfflineEvent[] = raw ? JSON.parse(raw) : [];
    queue.push({ ...event, timestamp: Date.now() });
    localStorage.setItem(key, JSON.stringify(queue));
  } catch {
    // Silently fail
  }
};

export const drainOfflineQueue = async (ownerKey: string): Promise<number> => {
  try {
    if (!ownerKey) return 0;
    const key = offlineQueueKey(ownerKey);
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const queue: OfflineEvent[] = JSON.parse(raw);
    if (!queue.length) return 0;

    let sent = 0;
    const remaining: OfflineEvent[] = [];

    for (const event of queue) {
      try {
        const response = await fetch("/api/events", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            eventType: event.eventType,
            label: event.label,
            amount: event.amount,
            metadata: event.metadata,
          }),
        });
        if (response.ok) sent++;
        else remaining.push(event);
      } catch {
        remaining.push(event);
      }
    }

    localStorage.setItem(key, JSON.stringify(remaining));
    return sent;
  } catch {
    return 0;
  }
};
