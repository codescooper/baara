"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Shop, Product, Expense, Receipt, Credit, SyncState, ShopPermissions, ShopRole } from "../types";
import { localScopeKey, shopIdFromScope, legacyArchive, loadLocal, saveLocal, fetchSnapshot, pushSnapshot, drainOfflineQueue, discardStagedExpenseEvents, resolveConflict, saveConflictCopy, readConflictCopy, completeConflictCopy, acknowledgeLocal, hasUnsyncedLocal } from "../lib/sync";
import type { AppState, PendingConflict } from "../lib/sync";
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
  const [syncTick, setSyncTick] = useState(0);
  const inFlight = useRef(false);
  const acknowledged = useRef("");
  const latestState = useRef<AppState>({ shop, products, expenses, sales, credits });
  useLayoutEffect(() => {
    latestState.current = { shop, products, expenses, sales, credits };
  }, [shop, products, expenses, sales, credits]);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);

  // Load data on mount
  useEffect(() => {
    let cancelled = false;
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    const isLocalPreview =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if ("serviceWorker" in navigator && !isLocalPreview)
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);

    fetchSnapshot()
      .then(({ user, snapshot, updatedAt }) => {
        if (cancelled) return;
        cloudVersionRef.current = updatedAt;
        setIdentity(user.name);
        const scope = localScopeKey(user.email, user.shopId);
        setIdentityEmail(user.email);
        setIdentityKey(scope);
        setAuthProvider(user.provider);
        setIsAdmin(user.isAdmin);
        setRole(user.role);
        setPermissions(user.permissions);
        const cached = loadLocal(scope);
        const interrupted = readConflictCopy(scope) || (cached && hasUnsyncedLocal(scope, cached, snapshot) ? { local: cached, cloud: snapshot, cloudUpdatedAt: updatedAt, savedAt: new Date().toISOString() } : null);
        if (interrupted) {
          const pending = { ...interrupted, cloud: snapshot, cloudUpdatedAt: updatedAt };
          conflictRef.current = pending; setConflict(pending);
          try { saveConflictCopy(scope, pending); } catch { setSyncError('Copie locale non enregistrée. Libérez de l’espace avant de choisir une version.'); }
          setShop(pending.local.shop); setProducts(pending.local.products); setExpenses(pending.local.expenses); setSales(pending.local.sales); setCredits(pending.local.credits);
          setSyncState("conflict"); return;
        }
        if (snapshot) {
          acknowledgeLocal(scope, snapshot);
          setShop(snapshot.shop || null);
          setProducts(withPersistentQrIds(snapshot.products || []));
          setExpenses(snapshot.expenses || []);
          setSales(withPersistentReceiptQrTokens(snapshot.sales || []));
          setCredits(snapshot.credits || []);
        } else {
          const cached = loadLocal(scope);
          if (cached) {
            setShop(cached.shop);
            setProducts(withPersistentQrIds(cached.products));
            setExpenses(cached.expenses);
            setSales(withPersistentReceiptQrTokens(cached.sales));
            setCredits(cached.credits);
          }
        }
        setSyncState("synced");
      })
      .catch(() => { if (!cancelled) setSyncState("local"); })
      .finally(() => { if (!cancelled) setSyncReady(true); });

    return () => {
      cancelled = true;
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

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
      pushSnapshot(outgoing, cloudVersionRef.current, shopIdFromScope(identityKey))
        .then((outcome) => {
          if (outcome.status === "conflict") {
            if (!conflictRef.current) {
              const pending: PendingConflict = {
                local: latestState.current,
                cloud: outcome.cloud,
                cloudUpdatedAt: outcome.updatedAt,
                savedAt: new Date().toISOString(),
              };
              conflictRef.current = pending;
              setConflict(pending);
              try { saveConflictCopy(identityKey, pending); } catch { setSyncError("Copie de sécurité non enregistrée : libérez de l’espace local avant de choisir une version."); }
            }
            setSyncState("conflict");
            return;
          }
          const staged=new Set(outcome.stagedExpenseIds||[]);
          const committed=staged.size ? {...outgoing,expenses:outgoing.expenses.filter(row=>!staged.has(row.id))} : outgoing;
          acknowledged.current = JSON.stringify(committed);
          acknowledgeLocal(identityKey, committed);
          if(staged.size){setExpenses(rows=>rows.filter(row=>!staged.has(row.id)));setExpenseDraftNotice(true); window.dispatchEvent(new Event("barafor-expense-drafts"));}
          cloudVersionRef.current = outcome.updatedAt || cloudVersionRef.current;
          setSyncState("synced");
          if(staged.size) discardStagedExpenseEvents(identityKey, outgoing.expenses.filter(row=>staged.has(row.id)));
          void drainOfflineQueue(identityKey);
        })
        .catch(() => setSyncState("error"))
        .finally(() => { inFlight.current = false; if (!conflictRef.current && JSON.stringify(latestState.current) !== outgoingHash) setSyncTick(n => n + 1); });
    }, 700);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [shop, products, expenses, sales, credits, syncReady, identityKey, online, syncTick]);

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
      const decision = resolveConflict(choice, pending);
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
      setShop(normalized.shop); setProducts(withPersistentQrIds(normalized.products));
      setExpenses(normalized.expenses); setSales(withPersistentReceiptQrTokens(normalized.sales)); setCredits(normalized.credits);
      conflictRef.current = null; setConflict(null); setSyncState("synced");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Impossible de résoudre le conflit. Les deux versions sont conservées.");
      setSyncState("conflict");
    } finally { inFlight.current = false; }
  }, [identityKey]);

  return {
    ...state,
    online,
    syncState,
    syncError,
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
