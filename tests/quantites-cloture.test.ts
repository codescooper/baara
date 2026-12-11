// AUDIT P1-12 : ventes au poids / au volume et remboursements de crédit à la clôture.
import test from "node:test";
import assert from "node:assert/strict";
import { clampCartQuantity, decrementStock, isDivisible, lineTotal, todaysRepayments } from "../app/lib/utils.ts";
import type { Credit, Product } from "../app/types.ts";

test("P1-12 — on vend 1,5 kg ou 0,75 litre, au gramme près", () => {
  assert.ok(isDivisible("kg") && isDivisible("litre") && !isDivisible("pièce"));
  assert.equal(clampCartQuantity(1.5, 10, true), 1.5);
  assert.equal(clampCartQuantity(1.5, 10), 1, "une pièce reste entière");
  assert.equal(clampCartQuantity(0.12345, 10, true), 0.123);
  assert.equal(clampCartQuantity(12, 2.25, true), 2.25, "jamais plus que le stock");
  assert.equal(lineTotal(1250, 1.5), 1875);
  assert.equal(lineTotal(999, 0.333), 333, "montant arrondi à l'unité monétaire");
  const rice = { id: 1, name: "Riz", price: 600, stock: 2.3, min: 0, unit: "kg" } as Product;
  assert.equal(decrementStock([rice], { 1: 0.1 })[0].stock, 2.2, "pas d'écart de virgule flottante");
});

test("P1-12 — la clôture compte les remboursements de crédit reçus le jour même", () => {
  const now = new Date("2026-12-11T15:00:00");
  const today = new Date("2026-12-11T09:30:00").toISOString();
  const yesterday = new Date("2026-12-10T18:00:00").toISOString();
  const credits = [
    { id: 1, customer: "Awa", phone: "", amount: 10000, paid: 7000, due: "", reason: "", payments: [{ id: "a", amount: 4000, at: yesterday }, { id: "b", amount: 3000, at: today }] },
    { id: 2, customer: "Kofi", phone: "", amount: 5000, paid: 2000, due: "", reason: "", payments: [{ id: "c", amount: 2000, at: today }] },
    { id: 3, customer: "Annulé", phone: "", amount: 1000, paid: 1000, due: "", reason: "", cancelled: true, payments: [{ id: "d", amount: 1000, at: today }] },
    { id: 4, customer: "Ancien", phone: "", amount: 800, paid: 800, due: "", reason: "" },
  ] as Credit[];
  assert.equal(todaysRepayments(credits, now), 5000);
});
