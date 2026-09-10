"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Shop, Product, Expense, Receipt, Credit, SyncState, ShopPermissions, ShopRole } from "../types";
import { loadLocal, saveLocal, fetchSnapshot, pushSnapshot, drainOfflineQueue } from "../lib/sync";
import type { AppState } from "../lib/sync";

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
  const [identityKey, setIdentityKey] = useState("");
  const [authProvider, setAuthProvider] = useState<"chatgpt" | "local">("chatgpt");
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<ShopRole>("owner");
  const [permissions, setPermissions] = useState<ShopPermissions>({ viewSensitiveFinance: true, viewDailyBalance: true, manageTeam: true, sell: true, manageStock: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: true, manageSubscription: true, backupRestore: true });
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudVersionRef = useRef<string | null>(null);

  // Load data on mount
  useEffect(() => {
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
        cloudVersionRef.current = updatedAt;
        setIdentity(user.name);
        setIdentityKey(user.email);
        setAuthProvider(user.provider);
        setIsAdmin(user.isAdmin);
        setRole(user.role);
        setPermissions(user.permissions);
        if (snapshot) {
          setShop(snapshot.shop || null);
          setProducts(withPersistentQrIds(snapshot.products || []));
          setExpenses(snapshot.expenses || []);
          setSales(withPersistentReceiptQrTokens(snapshot.sales || []));
          setCredits(snapshot.credits || []);
        } else {
          const cached = loadLocal(user.email);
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
      .catch(() => setSyncState("local"))
      .finally(() => setSyncReady(true));

    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  // Sync to cloud on data change
  useEffect(() => {
    if (identityKey) {
      saveLocal(identityKey, { shop, products, expenses, sales, credits });
    }
    if (!syncReady) return;

    // Drain offline queue when online
    if (online) {
      drainOfflineQueue(identityKey).then((n) => {
        if (n > 0) setSyncState("synced");
      });
    }

    if (!online) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      setSyncState("syncing");
      pushSnapshot({ shop, products, expenses, sales, credits }, cloudVersionRef.current)
        .then((updatedAt) => { cloudVersionRef.current = updatedAt || cloudVersionRef.current; setSyncState("synced"); })
        .catch(() => setSyncState("error"));
    }, 700);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [shop, products, expenses, sales, credits, syncReady, identityKey, online]);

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

  return {
    ...state,
    online,
    syncState,
    syncReady,
    identity,
    identityKey,
    authProvider,
    isAdmin,
    role,
    permissions,
    updateShop,
    updateProducts,
    updateExpenses,
    updateSales,
    updateCredits,
  };
}
