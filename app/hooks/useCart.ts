"use client";

import { useCallback, useState } from "react";
import type { Product, Cart, Receipt, ReceiptItem } from "../types";
import { clampCartQuantity, generateReceiptId, formatDate, isDivisible, lineTotal, roundQty } from "../lib/utils";
import { recordEvent } from "../lib/sync";

export function useCart(products: Product[], ownerKey: string) {
  const [cart, setCart] = useState<Cart>({});
  const [salePrices, setSalePrices] = useState<Record<number, number>>({});

  // The stock may have changed since an item was put in the cart (stock correction,
  // another device): never sell more than what is left.
  const cartItems = products
    .map((p) => ({ product: p, qty: clampCartQuantity(cart[p.id] || 0, p.stock, isDivisible(p.unit)) }))
    .filter(({ qty }) => qty > 0)
    .map(({ product: p, qty }) => ({
      ...p,
      qty,
      price: salePrices[p.id] ?? p.price,
      cost: p.cost,
    }));

  const total = cartItems.reduce((sum, item) => sum + lineTotal(item.price, item.qty), 0);
  const totalItems = roundQty(cartItems.reduce((sum, item) => sum + item.qty, 0));

  const addToCart = useCallback(
    (id: number) => {
      const product = products.find((p) => p.id === id);
      if (!product) return;
      setCart((current) => ({
        ...current,
        [id]: clampCartQuantity((current[id] || 0) + 1, product.stock, isDivisible(product.unit)),
      }));
      return product.name;
    },
    [products]
  );

  const updateQuantity = useCallback((id: number, qty: number) => {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    const nextQuantity = clampCartQuantity(qty, product.stock, isDivisible(product.unit));
    setCart((current) => ({ ...current, [id]: nextQuantity }));
    if (!nextQuantity) {
      setSalePrices((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }, [products]);

  const updatePrice = useCallback((id: number, price: number) => {
    const product = products.find((item) => item.id === id);
    const rounded = Math.round(price);
    if (!product || !cart[id] || !Number.isFinite(rounded) || rounded < 1 || rounded > 1_000_000_000) return false;
    setSalePrices((current) => ({ ...current, [id]: rounded }));
    return true;
  }, [cart, products]);

  const clearCart = useCallback(() => {
    setCart({});
    setSalePrices({});
  }, []);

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
      setSalePrices({});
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
    for (const item of cartItems) decrement[item.id] = item.qty;
    return decrement;
  }, [cartItems]);

  return {
    cart,
    salePrices,
    cartItems,
    total,
    totalItems,
    addToCart,
    updateQuantity,
    updatePrice,
    clearCart,
    checkout,
    getStockDecrement,
  };
}
