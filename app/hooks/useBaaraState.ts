"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Shop, Product, Expense, Receipt, Credit, SyncState, ShopPermissions, ShopRole } from "../types";
import { localScopeKey, shopIdFromScope, legacyArchive, loadLocal, saveLocal, fetchSnapshot, pushSnapshot, drainOfflineQueue, discardStagedExpenseEvents, resolveConflict, saveConflictCopy, readConflictCopy, completeConflictCopy, acknowledgeLocal, hasUnsyncedLocal, readAcknowledged, saveCloudVersion, readCloudVersion, saveLastSession, readLastSession, clearLastSession, SyncHttpError, mergeBase, tabId, readPendingPushes, rememberPush, clearPendingPushes, STORAGE_FULL_EVENT } from "../lib/sync";
import type { AppState, PendingConflict, SessionUser } from "../lib/sync";
import { mergeSnapshots } from "../lib/merge";
import { recentSales } from "../lib/sales-window";

const REFRESH_MS = 30_000;
const RETRY_MS = [5_000, 15_000, 30_000, 60_000];
import { permissionsForRole } from "../lib/permissions";

const withPersistentQrIds = (products: Product[]) =>
  products.map((product) => product.qrId ? product : { ...product, qrId: crypto.randomUUID() });

const withPersistentReceiptQrTokens = (receipts: Receipt[]) =>
  receipts.map((receipt) => receipt.qrToken ? receipt : { ...receipt, qrToken: crypto.randomUUID() });

export function useBaaraState() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Receipt[]>([]);
  const [credits, setCredits] = useState<Credit[]>([]);
  const [online, setOnline] = useState(true);
  const [syncState, setSyncState] = useState<SyncState>("local");
  const [syncReady, setSyncReady] = useState(false);
  const [identity, setIdentity] = useState("");
  const [identityEmail, setIdentityEmail] = useState("");
  const [identityKey, setIdentityKey] = useState("");
  const [authProvider, setAuthProvider] = useState<"chatgpt" | "local">("chatgpt");
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<ShopRole>("owner");
  const [permissions, setPermissions] = useState<ShopPermissions>(() => permissionsForRole("owner"));
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudVersionRef = useRef<string | null>(null);
  const conflictRef = useRef<PendingConflict | null>(null);
  const [expenseDraftNotice,setExpenseDraftNotice]=useState(false);
  const [syncError, setSyncError] = useState("");
  // Information the shopkeeper must see after a sync (oversold stock, refused correction).
  const [syncNotice, setSyncNotice] = useState("");
  const [syncTick, setSyncTick] = useState(0);
  const inFlight = useRef(false);
  const acknowledged = useRef("");
  const latestState = useRef<AppState>({ shop, products, expenses, sales, credits });
  useLayoutEffect(() => {
    latestState.current = { shop, products, expenses, sales, credits };
  }, [shop, products, expenses, sales, credits]);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);
  const scopeRef = useRef("");
  const retryRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyState = useCallback((next: AppState) => {
    setShop(next.shop || null);
    setProducts(withPersistentQrIds(next.products || []));
    setExpenses(next.expenses || []);
    setSales(withPersistentReceiptQrTokens(next.sales || []));
    setCredits(next.credits || []);
  }, []);

  const applyUser = useCallback((user: SessionUser) => {
    setIdentity(user.name); setIdentityEmail(user.email); setAuthProvider(user.provider);
    setIsAdmin(user.isAdmin); setRole(user.role); setPermissions(user.permissions);
  }, []);

  const openConflict = useCallback((scope: string, pending: PendingConflict) => {
    conflictRef.current = pending; setConflict(pending);
    try { saveConflictCopy(scope, pending); } catch { setSyncError("Copie de sécurité non enregistrée : libérez de l’espace local avant de choisir une version."); }
    setSyncState("conflict");
  }, []);

  // Another device saved since our last agreement: fold its work and ours together.
  // Only the same field changed differently on both sides still asks the shopkeeper.
  // What this tab last agreed with the server: the base of its merges. Never the copy
  // another tab left in the shared storage (see mergeBase).
  const ownBase = useCallback((): { tab: string; acknowledged: AppState | null } => {
    let acknowledgedState: AppState | null = null;
    try { acknowledgedState = acknowledged.current ? JSON.parse(acknowledged.current) as AppState : null; } catch { acknowledgedState = null; }
    return { tab: tabId(), acknowledged: acknowledgedState };
  }, []);

  // `opening`: the local copy comes from storage (page just opened), not from this tab.
  const adoptCloud = useCallback((scope: string, cloud: AppState | null, version: string | null, local: AppState, appliedPushes: string[] = [], opening = false): boolean => {
    // A push applied by the server whose answer was lost is the true common base (AUDIT P1-1).
    const base = mergeBase(scope, appliedPushes, opening ? undefined : ownBase());
    const { state: merged, conflicts, oversold } = mergeSnapshots(base, local, cloud);
    if (conflicts.length) {
      openConflict(scope, { local, cloud, cloudUpdatedAt: version, savedAt: new Date().toISOString(), conflicts });
      return false;
    }
    if (oversold.length) setSyncNotice(`Vendu sur plusieurs appareils au-delà du stock — ${oversold.join(" ; ")}. Stock mis à 0 : comptez le rayon et corrigez si besoin.`);
    cloudVersionRef.current = version; saveCloudVersion(scope, version);
    if (cloud) { acknowledgeLocal(scope, cloud); acknowledged.current = JSON.stringify(cloud); }
    clearPendingPushes(scope);
    applyState(merged);
    return true;
  }, [applyState, openConflict, ownBase]);

  // Load data on mount
  useEffect(() => {
    let cancelled = false;
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    const storageFull = () => setSyncNotice("La mémoire de ce téléphone est pleine : les dernières opérations ne sont gardées que tant que la page reste ouverte. Restez connecté pour qu’elles partent au serveur, et libérez de la place (photos, vidéos, applications).");
    window.addEventListener(STORAGE_FULL_EVENT, storageFull);

    const isLocalPreview =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    // One cache per release (AUDIT P1-11): a new release installs a new worker, which
    // drops the previous release's files instead of piling them up on the phone.
    if ("serviceWorker" in navigator && !isLocalPreview)
      navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(process.env.NEXT_PUBLIC_BAARA_BUILD || "dev")}`).catch(() => undefined);
    // Unsent sales live in this browser's storage: ask it not to clear them when the
    // phone runs out of space (granted to installed apps on Android).
    if (!isLocalPreview) void navigator.storage?.persist?.().catch(() => false);

    const lastSession = readLastSession();
    let pendingIds: string[] = [];
    try { pendingIds = lastSession ? readPendingPushes(localScopeKey(lastSession.email, lastSession.shopId)).map((row) => row.pushId) : []; } catch { pendingIds = []; }
    fetchSnapshot(pendingIds)
      .then(({ user, snapshot, updatedAt, appliedPushes }) => {
        if (cancelled) return;
        const scope = localScopeKey(user.email, user.shopId);
        saveLastSession(user);
        applyUser(user);
        scopeRef.current = scope;
        setIdentityKey(scope);
        const cached = loadLocal(scope);
        const interrupted = readConflictCopy(scope);
        if (interrupted) {
          const pending = { ...interrupted, cloud: snapshot, cloudUpdatedAt: updatedAt };
          applyState(pending.local);
          openConflict(scope, pending);
          return;
        }
        if (cached && hasUnsyncedLocal(scope, cached, snapshot)) {
          // Work done here while offline: merge it with the server copy and send it.
          if (!adoptCloud(scope, snapshot, updatedAt, cached, appliedPushes, true)) { applyState(cached); return; }
          setSyncState("synced");
          return;
        }
        cloudVersionRef.current = updatedAt; saveCloudVersion(scope, updatedAt);
        clearPendingPushes(scope);
        if (snapshot) {
          acknowledgeLocal(scope, snapshot);
          acknowledged.current = JSON.stringify(snapshot);
          applyState(snapshot);
        } else if (cached) applyState(cached);
        setSyncState("synced");
      })
      .catch((error) => {
        if (cancelled) return;
        const status = error instanceof SyncHttpError ? error.status : 0;
        if (status === 401) clearLastSession();
        const last = status === 401 || status === 403 ? null : readLastSession();
        if (!last) {
          setSyncState(status === 401 ? "error" : "local");
          if (status === 401) setSyncError(error.message);
          return;
        }
        // No network (or server down): open the shop from this device's last copy.
        const scope = localScopeKey(last.email, last.shopId);
        applyUser(last);
        scopeRef.current = scope;
        setIdentityKey(scope);
        cloudVersionRef.current = readCloudVersion(scope);
        const ack = readAcknowledged(scope);
        if (ack) acknowledged.current = JSON.stringify(ack);
        const cached = loadLocal(scope) || ack;
        if (cached) applyState(cached);
        setSyncState("local");
      })
      .finally(() => { if (!cancelled) setSyncReady(true); });

    return () => {
      cancelled = true;
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener(STORAGE_FULL_EVENT, storageFull);
    };
  }, [adoptCloud, applyState, applyUser, openConflict]);

  // Sync to cloud on data change
  useEffect(() => {
    if (!syncReady || !identityKey) return;
    saveLocal(identityKey, { shop, products, expenses, sales, credits });

    if (!online) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      // An unresolved conflict stops automatic writes: nothing is pushed over the other
      // device's work behind the shopkeeper's back (AUDIT D1).
      if (conflictRef.current || inFlight.current) return;
      const outgoing = { shop, products, expenses, sales, credits };
      const outgoingHash = JSON.stringify(outgoing);
      if (outgoingHash === acknowledged.current) {
        void drainOfflineQueue(identityKey);
        return;
      }
      inFlight.current = true;
      setSyncState("syncing");
      const earlier = readPendingPushes(identityKey).map((row) => row.pushId);
      const pushId = crypto.randomUUID();
      rememberPush(identityKey, { pushId, state: outgoing });
      pushSnapshot(outgoing, cloudVersionRef.current, shopIdFromScope(identityKey), pushId, earlier)
        .then((outcome) => {
          retryRef.current = 0;
          if (outcome.status === "conflict") {
            if (!conflictRef.current && adoptCloud(identityKey, outcome.cloud, outcome.updatedAt, latestState.current, outcome.appliedPushes)) {
              setSyncState("syncing");
              setSyncTick(n => n + 1);
            }
            return;
          }
          const staged=new Set(outcome.stagedExpenseIds||[]);
          let committed=staged.size ? {...outgoing,expenses:outgoing.expenses.filter(row=>!staged.has(row.id))} : outgoing;
          // Old sales now saved in the server's history leave this phone's copy (kept small).
          const kept = recentSales(committed.sales);
          if (kept !== committed.sales) {
            const keptIds = new Set(kept.map((sale) => sale.id));
            const archived = new Set(committed.sales.filter((sale) => !keptIds.has(sale.id)).map((sale) => sale.id));
            committed = { ...committed, sales: kept };
            setSales((rows) => rows.filter((sale) => !archived.has(sale.id)));
          }
          acknowledged.current = JSON.stringify(committed);
          acknowledgeLocal(identityKey, committed);
          clearPendingPushes(identityKey);
          if(staged.size){setExpenses(rows=>rows.filter(row=>!staged.has(row.id)));setExpenseDraftNotice(true); window.dispatchEvent(new Event("barafor-expense-drafts"));}
          cloudVersionRef.current = outcome.updatedAt || cloudVersionRef.current;
          saveCloudVersion(identityKey, cloudVersionRef.current);
          setSyncError("");
          setSyncState("synced");
          if(staged.size) discardStagedExpenseEvents(identityKey, outgoing.expenses.filter(row=>staged.has(row.id)));
          if (outcome.corrected?.length) {
            // The server kept the sales but not a stock correction beyond the cashier's
            // limit: take its stock back and say so.
            setSyncNotice(`Correction de stock non appliquée (limite du profil Caisse : 10 unités) pour ${outcome.corrected.join(", ")}. Les ventes sont bien enregistrées ; demandez au responsable de corriger le stock.`);
            const scope = identityKey;
            void fetchSnapshot(readPendingPushes(scope).map((row) => row.pushId)).then(({ snapshot, updatedAt, appliedPushes }) => {
              if (scopeRef.current === scope && !conflictRef.current) adoptCloud(scope, snapshot, updatedAt, latestState.current, appliedPushes);
            }).catch(() => undefined);
          }
          void drainOfflineQueue(identityKey);
        })
        .catch((error) => {
          setSyncState("error");
          if (error instanceof SyncHttpError && error.status === 401) { clearLastSession(); setSyncError(error.message); return; }
          if (error instanceof SyncHttpError && error.status === 412) { window.location.reload(); return; }
          // Refused by the server (4xx): sending the same copy again would be refused again.
          // Show why; a new change on this device tries again.
          if (error instanceof SyncHttpError && error.status >= 400 && error.status < 500) { setSyncError(error.message); return; }
          // Unstable 3G: keep trying with a growing delay; data stays on this device meanwhile.
          const delay = RETRY_MS[Math.min(retryRef.current, RETRY_MS.length - 1)];
          retryRef.current += 1;
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = setTimeout(() => setSyncTick(n => n + 1), delay);
        })
        .finally(() => { inFlight.current = false; if (!conflictRef.current && JSON.stringify(latestState.current) !== outgoingHash) setSyncTick(n => n + 1); });
    }, 700);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [shop, products, expenses, sales, credits, syncReady, identityKey, online, syncTick, adoptCloud]);

  // Pick up what other devices saved: on return to the app, when the network comes back
  // and every 30 s while open. Our own unsent work is merged, never dropped.
  useEffect(() => {
    if (!syncReady || !identityKey) return;
    let stopped = false;
    const refresh = async () => {
      if (stopped || !navigator.onLine || document.visibilityState === "hidden" || conflictRef.current || inFlight.current) return;
      inFlight.current = true;
      try {
        const { user, snapshot, updatedAt, appliedPushes } = await fetchSnapshot(readPendingPushes(scopeRef.current).map((row) => row.pushId));
        if (stopped || conflictRef.current) return;
        if (localScopeKey(user.email, user.shopId) !== scopeRef.current) { window.location.reload(); return; }
        saveLastSession(user); applyUser(user);
        if (updatedAt && updatedAt === cloudVersionRef.current) return;
        if (adoptCloud(scopeRef.current, snapshot, updatedAt, latestState.current, appliedPushes)) setSyncState("synced");
      } catch (error) {
        if (error instanceof SyncHttpError && error.status === 401) { clearLastSession(); setSyncError(error.message); setSyncState("error"); }
      } finally {
        inFlight.current = false;
        setSyncTick(n => n + 1);
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    void refresh();
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [syncReady, identityKey, adoptCloud, applyUser]);

  useEffect(() => () => { if (retryTimerRef.current) clearTimeout(retryTimerRef.current); }, []);

  const state: AppState = { shop, products, expenses, sales, credits };

  const updateShop = useCallback((s: Shop) => setShop(s), []);
  const updateProducts = useCallback(
    (action: Product[] | ((prev: Product[]) => Product[])) =>
      typeof action === "function" ? setProducts(action) : setProducts(action),
    []
  );
  const updateExpenses = useCallback(
    (action: Expense[] | ((prev: Expense[]) => Expense[])) =>
      typeof action === "function" ? setExpenses(action) : setExpenses(action),
    []
  );
  const updateSales = useCallback(
    (action: Receipt[] | ((prev: Receipt[]) => Receipt[])) =>
      typeof action === "function"
        ? setSales((previous) => withPersistentReceiptQrTokens(action(previous)))
        : setSales(withPersistentReceiptQrTokens(action)),
    []
  );
  const updateCredits = useCallback(
    (action: Credit[] | ((prev: Credit[]) => Credit[])) =>
      typeof action === "function" ? setCredits(action) : setCredits(action),
    []
  );

  // Explicit conflict resolution: either keep this device's copy (pushed with the server's
  // fresh revision) or adopt the cloud copy. Never both, never silently (AUDIT D1).
  const resolveSyncConflict = useCallback(async (choice: "local" | "cloud") => {
    const pending = conflictRef.current;
    if (!pending || inFlight.current) return;
    setSyncError(""); inFlight.current = true;
    try {
      // Both versions must be retained successfully before adopting either one.
      saveConflictCopy(identityKey, pending);
      const decision = resolveConflict(choice, pending, ownBase().acknowledged);
      let version = decision.version;
      let normalized = decision.state;
      if (decision.push) {
        const outcome = await pushSnapshot(decision.state, decision.version, shopIdFromScope(identityKey));
        if (outcome.status === "conflict") {
          const retry = { ...pending, cloud: outcome.cloud, cloudUpdatedAt: outcome.updatedAt, savedAt: new Date().toISOString() };
          conflictRef.current = retry; setConflict(retry); saveConflictCopy(identityKey, retry); return;
        }
        version = outcome.updatedAt;
        if(outcome.stagedExpenseIds?.length) {
          const staged=new Set(outcome.stagedExpenseIds);
          normalized={...decision.state,expenses:decision.state.expenses.filter(row=>!staged.has(row.id))};
          discardStagedExpenseEvents(identityKey, decision.state.expenses.filter(row=>staged.has(row.id)));
          setExpenseDraftNotice(true); window.dispatchEvent(new Event("barafor-expense-drafts"));
        }
      }
      completeConflictCopy(identityKey);
      acknowledged.current = JSON.stringify(normalized);
      acknowledgeLocal(identityKey, normalized);
      cloudVersionRef.current = version;
      saveCloudVersion(identityKey, version);
      setShop(normalized.shop); setProducts(withPersistentQrIds(normalized.products));
      setExpenses(normalized.expenses); setSales(withPersistentReceiptQrTokens(normalized.sales)); setCredits(normalized.credits);
      conflictRef.current = null; setConflict(null); setSyncState("synced");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Impossible de résoudre le conflit. Les deux versions sont conservées.");
      setSyncState("conflict");
    } finally { inFlight.current = false; }
  }, [identityKey, ownBase]);

  return {
    ...state,
    online,
    syncState,
    syncError,
    syncNotice,
    dismissSyncNotice: () => setSyncNotice(""),
    expenseDraftNotice,
    conflict,
    syncReady,
    identity,
    identityKey,
    exportLegacyArchive: () => legacyArchive(identityEmail),
    authProvider,
    isAdmin,
    role,
    permissions,
    updateShop,
    updateProducts,
    updateExpenses,
    updateSales,
    updateCredits,
    resolveSyncConflict,
  };
}
