import { createHash } from "node:crypto";

export function legacyExpenseDraftId(ownerId: string, expenseId: number): string {
  const hash = createHash("sha256").update(JSON.stringify(["legacy-expense-draft", ownerId, expenseId])).digest("hex");
  return hash.slice(0,8)+"-"+hash.slice(8,12)+"-5"+hash.slice(13,16)+"-a"+hash.slice(17,20)+"-"+hash.slice(20,32);
}
