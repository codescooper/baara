import type { BackupData, Credit, Expense, Product, Receipt, Shop } from "../types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isNonNegative = (value: unknown): value is number =>
  isFiniteNumber(value) && value >= 0;

const isShop = (value: unknown): value is Shop =>
  isRecord(value) &&
  ["name", "country", "currency", "language", "activity"].every((key) =>
    isString(value[key]) && value[key].trim().length > 0
  );

const isProduct = (value: unknown): value is Product =>
  isRecord(value) &&
  isFiniteNumber(value.id) &&
  isString(value.name) &&
  isString(value.emoji) &&
  (value.imageUrl === undefined || isString(value.imageUrl)) &&
  isNonNegative(value.price) &&
  isNonNegative(value.cost) &&
  isNonNegative(value.stock) &&
  isNonNegative(value.min) &&
  isString(value.unit);

const isExpense = (value: unknown): value is Expense =>
  isRecord(value) &&
  isFiniteNumber(value.id) &&
  isString(value.label) &&
  isString(value.category) &&
  isNonNegative(value.amount) &&
  (value.createdAt === undefined || isString(value.createdAt));

const isReceipt = (value: unknown): value is Receipt =>
  isRecord(value) &&
  isString(value.id) &&
  isNonNegative(value.total) &&
  isString(value.method) &&
  isString(value.date) &&
  Array.isArray(value.items) &&
  value.items.every(
    (item) =>
      isRecord(item) &&
      (item.productId === undefined || isFiniteNumber(item.productId)) &&
      isString(item.name) &&
      isNonNegative(item.qty) &&
      isNonNegative(item.price) &&
      (item.cost === undefined || isNonNegative(item.cost))
  );

const isCredit = (value: unknown): value is Credit =>
  isRecord(value) &&
  isFiniteNumber(value.id) &&
  isString(value.customer) &&
  isString(value.phone) &&
  isNonNegative(value.amount) &&
  isNonNegative(value.paid) &&
  isString(value.due) &&
  isString(value.reason);

export function parseBackup(text: string): BackupData {
  const value: unknown = JSON.parse(text);
  if (
    !isRecord(value) ||
    value.format !== "baara-backup" ||
    value.version !== 1 ||
    !isShop(value.shop) ||
    !Array.isArray(value.products) ||
    !value.products.every(isProduct) ||
    !Array.isArray(value.sales) ||
    !value.sales.every(isReceipt) ||
    (value.expenses !== undefined &&
      (!Array.isArray(value.expenses) || !value.expenses.every(isExpense))) ||
    (value.credits !== undefined &&
      (!Array.isArray(value.credits) || !value.credits.every(isCredit)))
  ) {
    throw new Error("Sauvegarde Barafor invalide");
  }
  return value as BackupData;
}
