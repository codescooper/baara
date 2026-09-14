"use client";

import { useCallback, useState } from "react";
import type { Product, Cart, Receipt, ReceiptItem } from "../types";
import { clampCartQuantity, generateReceiptId, formatDate } from "../lib/utils";
import { recordEvent } from "../lib/sync";

export function useCart(products: Product[], ownerKey: string) {
  const [cart, setCart] = useState<Cart>({});

  const cartItems = products
    .filter((p) => cart[p.id])
    .map((p) => ({
      ...p,
      qty: cart[p.id],
      cost: p.cost,
    }));

  const total = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalItems = Object.values(cart).reduce((a, b) => a + b, 0);

  const addToCart = useCallback(
    (id: number) => {
      const product = products.find((p) => p.id === id);
      if (!product) return;
      setCart((current) => ({
        ...current,
        [id]: Math.min((current[id] || 0) + 1, product.stock),
      }));
      return product.name;
    },
    [products]
  );

  const updateQuantity = useCallback((id: number, qty: number) => {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    setCart((current) => ({
      ...current,
      [id]: clampCartQuantity(qty, product.stock),
    }));
  }, [products]);

  const clearCart = useCallback(() => setCart({}), []);

  /** Create receipt and record event. Returns the receipt. Stock is NOT modified here. */
  const checkout = useCallback(
    (method: string): Receipt | null => {
      if (!cartItems.length) return null;

      const items: ReceiptItem[] = cartItems.map((i) => ({
        productId: i.id,
        name: i.name,
        qty: i.qty,
        price: i.price,
        cost: i.cost,
      }));

      const receipt: Receipt = {
        id: generateReceiptId(),
        qrToken: crypto.randomUUID(),
        items,
        total,
        method,
        date: formatDate(),
        createdAt: new Date().toISOString(),
      };

      setCart({});
      recordEvent(
        "sale",
        `Vente ${receipt.id}`,
        receipt.total,
        { saleId: receipt.id, method, items: receipt.items },
        ownerKey
      );

      return receipt;
    },
    [cartItems, total, ownerKey]
  );

  /** Get a map of product id -> qty to decrement from stock */
  const getStockDecrement = useCallback(() => {
    const decrement: Record<number, number> = {};
    for (const [id, qty] of Object.entries(cart)) {
      if (qty > 0) decrement[Number(id)] = qty;
    }
    return decrement;
  }, [cart]);

  return {
    cart,
    cartItems,
    total,
    totalItems,
    addToCart,
    updateQuantity,
    clearCart,
    checkout,
    getStockDecrement,
  };
}
