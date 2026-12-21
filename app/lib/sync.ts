import type { Shop, Product, Expense, Receipt, Credit, ShopPermissions, ShopRole } from "../types";
import { readApiJson } from "./http";
import { permissionsForRole } from "./permissions";
import { mergeSnapshots } from "./merge";

export type AppState = {
  shop: Shop | null;
  products: Product[];
  expenses: Expense[];
  sales: Receipt[];
  credits: Credit[];
};

// Server-authorized shop scope. Never migrate email-only caches automatically.
export function localScopeKey(email: string, shopId: string): string {
  if (!email || !shopId) throw new Error("Périmètre boutique manquant. Rechargez la page.");
  return `v2:${JSON.stringify([email.toLowerCase(), shopId])}`;
}
export function shopIdFromScope(key: string): string {
  if (!key.startsWith("v2:")) throw new Error("Périmètre boutique invalide.");
  const parts = JSON.parse(key.slice(3));
  if (!Array.isArray(parts) || typeof parts[1] !== "string" || !parts[1]) throw new Error("Périmètre boutique invalide.");
  return parts[1];
}
export function legacyArchive(email: string): string {
  const entries: Record<string, unknown> = {};
  for (const prefix of ["baara-data:", "baara-conflict-copy:", "baara-sync-ack:", "baara-restore-checkpoint:", "baara-offline-queue:"]) {
    const value = localStorage.getItem(prefix + email);
    if (value !== null) entries[prefix] = value;
  }
  // Deliberately not baara-backup: this unscoped archive is for manual recovery only.
  return JSON.stringify({ format: "baara-legacy-unscoped-archive", warning: "Ancienne boutique non identifiée. Ne pas importer automatiquement.", entries }, null, 2);
}

const STORAGE_PREFIX = "baara-data:";
const acknowledgementKey = (key: string) => `baara-sync-ack:${key}`;
// Every tab of a browser shares this storage. A merge treats "on the base, missing here"
// as deleted here, so the base must be what THIS copy last agreed with the server: a base
// written by another tab, newer than this copy, made a stale tab erase everything the
// other tab had added (incident of 21/12/2026). Each write is tagged with its tab.
let currentTab = "";
export const tabId = () => (currentTab ||= typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const ackTabKey = (key: string) => `baara-sync-ack-tab:${key}`;
const dataTabKey = (key: string) => `baara-data-tab:${key}`;
const readTag = (name: string) => { try { return localStorage.getItem(name); } catch { return null; } };
export function acknowledgeLocal(key: string, state: AppState) {
  try { localStorage.setItem(acknowledgementKey(key), JSON.stringify(state)); localStorage.setItem(ackTabKey(key), tabId()); } catch { /* fail safe: next load presents a conflict */ }
}
export function readAcknowledged(key: string): AppState | null {
  try { const raw = localStorage.getItem(acknowledgementKey(key)); return raw ? JSON.parse(raw) as AppState : null; } catch { return null; }
}

// Pushes sent but not yet confirmed (AUDIT P1-1). If the answer of a push is lost, the
// server may have applied it anyway: it then says so, and the next merge starts from what
// was sent instead of the older acknowledged copy, so nothing is counted twice.
export type PendingPush = { pushId: string; state: AppState; tab?: string };
const pendingKey = (key: string) => `baara-sync-pending:${key}`;
const MAX_PENDING = 3;
export function readPendingPushes(key: string): PendingPush[] {
  try { const rows = JSON.parse(localStorage.getItem(pendingKey(key)) || "[]"); return Array.isArray(rows) ? rows.filter((row) => typeof row?.pushId === "string" && row.state) : []; } catch { return []; }
}
export function rememberPush(key: string, push: PendingPush) {
  push = { ...push, tab: push.tab || tabId() };
  const rows = [...readPendingPushes(key), push].slice(-MAX_PENDING);
  // Storage full: the push still goes out, only the lost-answer protection is skipped.
  try { localStorage.setItem(pendingKey(key), JSON.stringify(rows)); } catch { try { localStorage.setItem(pendingKey(key), JSON.stringify([push])); } catch { /* best effort */ } }
}
export function clearPendingPushes(key: string) {
  try { localStorage.removeItem(pendingKey(key)); } catch { /* best effort */ }
}
/**
 * Base for the next merge: the latest push the server says it applied, else the
 * acknowledged copy, both taken from the tab that wrote `local`. In a running tab that is
 * this tab, with its own acknowledged copy kept in memory (`own`). On opening, it is the
 * tab that last saved the stored copy; when the stored base comes from another tab, there
 * is no trustworthy base and nothing is taken as deleted (an item may come back, none is
 * lost).
 */
export function mergeBase(key: string, applied: string[] = [], own?: { tab: string; acknowledged: AppState | null }): AppState | null {
  const writer = own ? own.tab : readTag(dataTabKey(key));
  const done = readPendingPushes(key).filter((row) => applied.includes(row.pushId) && (!writer || row.tab === writer));
  if (done.length) return done[done.length - 1].state;
  if (own) return own.acknowledged;
  // Copies saved before tabs were tagged: same behaviour as before.
  if (!writer) return readAcknowledged(key);
  return readTag(ackTabKey(key)) === writer ? readAcknowledged(key) : null;
}
const pendingHeader = (ids: string[]): Record<string, string> => ids.length ? { "x-barafor-pending": ids.join(",") } : {};

// Last server revision and signed-in scope, kept so the shop still opens without network.
const versionKey = (key: string) => `baara-sync-version:${key}`;
export function saveCloudVersion(key: string, version: string | null) {
  try { if (version) localStorage.setItem(versionKey(key), version); } catch { /* best effort */ }
}
export function readCloudVersion(key: string): string | null {
  try { return localStorage.getItem(versionKey(key)); } catch { return null; }
}
export type SessionUser = Awaited<ReturnType<typeof fetchSnapshot>>["user"];
const LAST_SESSION = "baara-last-session";
export function saveLastSession(user: SessionUser) {
  try { localStorage.setItem(LAST_SESSION, JSON.stringify(user)); } catch { /* best effort */ }
}
export function readLastSession(): SessionUser | null {
  try {
    const user = JSON.parse(localStorage.getItem(LAST_SESSION) || "null") as SessionUser | null;
    return user?.email && user.shopId ? user : null;
  } catch { return null; }
}
export function clearLastSession() {
  try { localStorage.removeItem(LAST_SESSION); } catch { /* best effort */ }
}

// Error carrying the HTTP status, so "no network" can be told apart from "signed out".
export class SyncHttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export function hasUnsyncedLocal(key: string, cached: AppState, cloud: AppState | null) {
  const local = JSON.stringify(cached);
  return local !== JSON.stringify(cloud) && localStorage.getItem(acknowledgementKey(key)) !== local;
}

export const loadLocal = (key: string): AppState | null => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

// A full phone must not lose work in silence (AUDIT P1-12): the app is told, and says so.
export const STORAGE_FULL_EVENT = "barafor-storage-full";
const reportStorageFull = () => {
  try { window.dispatchEvent(new Event(STORAGE_FULL_EVENT)); } catch { /* no window: nothing to warn */ }
};

export const saveLocal = (key: string, state: AppState): void => {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(state));
    localStorage.setItem(dataTabKey(key), tabId());
  } catch {
    reportStorageFull();
  }
};

export const fetchSnapshot = async (pendingIds: string[] = []): Promise<{
  user: { shopId: string; email: string; name: string; provider: "chatgpt" | "local"; isAdmin: boolean; role: ShopRole; permissions: ShopPermissions };
  snapshot: AppState | null;
  updatedAt: string | null;
  appliedPushes: string[];
}> => {
  const response = await fetch("/api/sync", { headers: pendingHeader(pendingIds) });
  if (!response.ok) {
    let message = "Impossible de récupérer vos données. Vérifiez votre connexion.";
    try { const body = await response.json() as { error?: unknown }; if (typeof body.error === "string") message = body.error; } catch { /* keep default */ }
    throw new SyncHttpError(message, response.status);
  }
  const cloud = await readApiJson<{ user?: { shopId?: string; email?: string; name?: string; provider?: string; isAdmin?: boolean; role?: ShopRole; permissions?: ShopPermissions }; snapshot?: AppState | null }>(response, "Impossible de récupérer vos données. Vérifiez votre connexion.");
  if (!cloud.user?.shopId || !cloud.user?.email) throw new Error("Périmètre boutique absent. Rechargez la page.");
  const ownerPermissions = permissionsForRole("owner");
  return {
    user: {
      shopId: cloud.user.shopId,
      email: cloud.user?.email || "compte",
      name: cloud.user?.name || cloud.user?.email || "Compte Barafor",
      provider: cloud.user?.provider === "local" ? "local" : "chatgpt",
      isAdmin: cloud.user?.isAdmin === true,
      role: cloud.user?.role || "owner",
      permissions: cloud.user?.permissions || ownerPermissions,
    },
    snapshot: cloud.snapshot || null,
    updatedAt: typeof (cloud as { updatedAt?: unknown }).updatedAt === "string" ? (cloud as { updatedAt: string }).updatedAt : null,
    appliedPushes: appliedList((cloud as { appliedPushes?: unknown }).appliedPushes),
  };
};

export type PushOutcome =
  | { status: "synced"; updatedAt: string; stagedExpenseIds?: number[]; corrected?: string[] }
  | { status: "conflict"; updatedAt: string | null; cloud: AppState | null; appliedPushes: string[] };
const appliedList = (value: unknown) => Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

// A 409 is data, not a dead end: the server revision and state travel back with the
// refusal so the shopkeeper can choose what to keep (AUDIT D1).
export const pushSnapshot = async (state: AppState, expectedVersion: string | null, shopId: string, pushId?: string, pendingIds: string[] = []): Promise<PushOutcome> => {
  const response = await fetch("/api/sync", {
    method: "PUT",
    headers: { "content-type": "application/json", "x-barafor-shop": shopId, ...(expectedVersion ? { "x-barafor-version": expectedVersion } : {}), ...(pushId ? { "x-barafor-push": pushId } : {}), ...pendingHeader(pendingIds) },
    body: JSON.stringify(state),
  });
  if (response.status === 409) {
    const raw = await response.text();
    let payload: { updatedAt?: unknown; snapshot?: unknown; appliedPushes?: unknown } = {};
    try { payload = raw ? JSON.parse(raw) as typeof payload : {}; } catch { payload = {}; }
    return {
      status: "conflict",
      updatedAt: typeof payload.updatedAt === "string" ? payload.updatedAt : null,
      cloud: (payload.snapshot as AppState | null) ?? null,
      appliedPushes: appliedList(payload.appliedPushes),
    };
  }
  if (response.status === 401) throw new SyncHttpError("Votre session a expiré. Reconnectez-vous : vos données restent sur cet appareil.", 401);
  // Any other refusal is final: sending the same copy again would be refused again.
  if (response.status >= 400 && response.status < 500) {
    let message = "La sauvegarde en ligne a été refusée. Vos données restent sur cet appareil.";
    try { const body = await response.json() as { error?: unknown }; if (typeof body.error === "string" && body.error) message = `${body.error} Vos données restent sur cet appareil.`; } catch { /* keep default */ }
    throw new SyncHttpError(message, response.status);
  }
  const data = await readApiJson<{ ok?: boolean; updatedAt?: string; stagedExpenseIds?:number[]; corrected?: string[] }>(response, "La sauvegarde en ligne a échoué. Vos données restent sur cet appareil.");
  return { status: "synced", updatedAt: data.updatedAt || expectedVersion || "", stagedExpenseIds:data.stagedExpenseIds, corrected: Array.isArray(data.corrected) ? data.corrected : undefined };
};

export type PendingConflict = {
  local: AppState;
  cloud: AppState | null;
  cloudUpdatedAt: string | null;
  savedAt: string;
  // Fields changed differently on both devices, shown to the shopkeeper.
  conflicts?: string[];
};

const conflictCopyKey = (key: string) => `baara-conflict-copy:${key}`;

// The local copy is written down before any resolution, so "keep cloud" can never
// destroy unsynced sales without a recoverable trace.
export const saveConflictCopy = (key: string, conflict: PendingConflict) => {
  if (!key) throw new Error("Identité manquante pour conserver le conflit.");
  const encoded = JSON.stringify(conflict);
  localStorage.setItem(conflictCopyKey(key), encoded);
  if (localStorage.getItem(conflictCopyKey(key)) !== encoded) throw new Error("Copie locale non conservée. Libérez de l’espace avant de continuer.");
};
export const completeConflictCopy = (key: string) => {
  const raw = localStorage.getItem(conflictCopyKey(key));
  if (raw) localStorage.setItem(conflictCopyKey(key), JSON.stringify({ ...JSON.parse(raw), resolved: true }));
};

export const readConflictCopy = (key: string): PendingConflict | null => {
  try {
    const raw = localStorage.getItem(conflictCopyKey(key));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && !parsed.resolved ? parsed as PendingConflict : null;
  } catch { return null; }
};

export type ConflictDecision = { state: AppState; version: string | null; push: boolean };

// The choice only decides the fields changed differently on both devices. Sales,
// expenses, credits and stock movements of both devices are always kept (merged from
// the last copy they agreed on), so neither button can erase the other device's work.
// The result is sent with the version the server just reported.
export const resolveConflict = (
  choice: "local" | "cloud",
  conflict: Pick<PendingConflict, "local" | "cloud" | "cloudUpdatedAt">,
  base: AppState | null = null,
): ConflictDecision =>
  ({ state: mergeSnapshots(base, conflict.local, conflict.cloud, choice).state, version: conflict.cloudUpdatedAt, push: true });

// Resolves to false while the sale is not synced yet: the server only publishes a receipt
// copied from a sale it has archived, and the next synchronisation will publish it.
export const publishReceipt = async (receipt: Receipt, shop: Shop, scope: string): Promise<boolean> => {
  const response = await fetch("/api/receipts", {
    method: "POST",
    headers: { "content-type": "application/json", "x-barafor-shop": shopIdFromScope(scope) },
    body: JSON.stringify({ receipt, shop }),
  });
  const data = await readApiJson<{ ok?: boolean; pending?: boolean }>(response, "Le reçu sera publié à la prochaine synchronisation.");
  return !data.pending;
};

export const recordEvent = async (
  eventType: string,
  label: string,
  amount: number,
  metadata: object = {},
  ownerKey = ""
): Promise<string | null> => {
  // Named once, here: a replay of the same operation is recognised by the server, and the
  // journal keeps the time of the operation, not the time the queue was sent (AUDIT P1-12).
  const clientRef = crypto.randomUUID();
  const occurredAt = new Date().toISOString();
  try {
    const response = await fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json", "x-barafor-shop": shopIdFromScope(ownerKey) },
      body: JSON.stringify({ eventType, label, amount, metadata, clientRef, occurredAt }),
    });
    if (!response.ok && !retryable(response.status)) return null;
    const data = await readApiJson<{ reference?: string }>(response);
    return data.reference || null;
  } catch {
    // Store in offline queue
    if (ownerKey) queueOfflineEvent(ownerKey, { eventType, label, amount, metadata, clientRef, occurredAt });
    return null;
  }
};

// A refusal that will never change (bad data, missing right) is not replayed forever;
// signed-out, shop switched, overload and server errors are kept for later.
const retryable = (status: number) => status >= 500 || [401, 408, 412, 429].includes(status);

type OfflineEvent = {
  eventType: string;
  label: string;
  amount: number;
  metadata: object;
  timestamp: number;
  clientRef?: string;
  occurredAt?: string;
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
    reportStorageFull();
  }
};

// A recovered expense is not a journal movement until an administrator accepts it.
export const discardStagedExpenseEvents = (ownerKey: string, rows: Expense[]) => {
  const key = offlineQueueKey(ownerKey);
  try {
    const queued: OfflineEvent[] = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify(queued.filter(event => {
      if (!event.eventType.startsWith("expense")) return true;
      const meta = event.metadata as { expenseId?: number; category?: string };
      return !rows.some(row => row.id === meta.expenseId ||
        (meta.expenseId === undefined && event.eventType === "expense" &&
         event.amount === row.amount && event.label === row.label && meta.category === row.category &&
         Math.abs(event.timestamp - Date.parse(row.createdAt || "")) < 60_000));
    })));
  } catch { /* Leave the local copy intact if storage writes are unavailable. */ }
};

const activeDrains = new Set<string>();
export const drainOfflineQueue = async (ownerKey: string): Promise<number> => {
  if (!ownerKey || activeDrains.has(ownerKey)) return 0;
  activeDrains.add(ownerKey);
  try {
    const key = offlineQueueKey(ownerKey);
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const queue: OfflineEvent[] = (JSON.parse(raw) as OfflineEvent[]).map((event) => event.clientRef ? event : { ...event, clientRef: crypto.randomUUID() });
    if (!queue.length) return 0;

    let sent = 0;
    const remaining: OfflineEvent[] = [];

    for (const event of queue) {
      try {
        const response = await fetch("/api/events", {
          method: "POST",
          headers: { "content-type": "application/json", "x-barafor-shop": shopIdFromScope(ownerKey) },
          body: JSON.stringify({
            eventType: event.eventType,
            label: event.label,
            amount: event.amount,
            metadata: event.metadata,
            // Older queued events have no reference: they get one now, kept on retry.
            clientRef: event.clientRef,
            occurredAt: event.occurredAt || new Date(event.timestamp).toISOString(),
          }),
        });
        if (response.ok) sent++;
        else if (retryable(response.status)) remaining.push(event);
      } catch {
        remaining.push(event);
      }
    }

    const current: OfflineEvent[] = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([...remaining, ...current.slice(queue.length)]));
    return sent;
  } catch {
    return 0;
  } finally {
    activeDrains.delete(ownerKey);
  }
};
