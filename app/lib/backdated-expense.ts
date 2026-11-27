import { EXPENSE_CATEGORIES } from "./utils.ts";

export const shopDay = (date = new Date()) => date.toISOString().slice(0, 10); // Africa/Abidjan (UTC)
export const expenseDay = (raw: unknown, now = new Date()) => {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < "2000-01-01" || raw >= shopDay(now)) return null;
  const date = new Date(raw + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && shopDay(date) === raw ? raw : null;
};
export const validExpenseAmounts = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 1_000_000_000;
export const isExpenseCategory = (value: unknown): value is string =>
  typeof value === "string" && EXPENSE_CATEGORIES.some(category => category === value);


function isExpenseRecord(value:unknown):value is {id:number;createdAt?:string} {
  return !!value && typeof value==="object" && Number.isSafeInteger((value as {id?:unknown}).id);
}

export function legacyExpenseDatesAllowed(incoming:unknown,previous:unknown,now=new Date()) {
  if(incoming===undefined)return true;
  if(!Array.isArray(incoming))return false;
  const dates=new Map((Array.isArray(previous)?previous:[]).filter(isExpenseRecord).map(row=>[row.id,row.createdAt]));
  const ids=new Set<number>();
  return incoming.every(row=>{
    if(!isExpenseRecord(row)||ids.has(row.id))return false;
    ids.add(row.id);
    if(dates.has(row.id))return dates.get(row.id)===row.createdAt;
    return typeof row.createdAt==="string" && Number.isFinite(Date.parse(row.createdAt)) &&
      Date.parse(row.createdAt)<=now.getTime()+120000 && shopDay(new Date(row.createdAt))===shopDay(now);
  });
}


type HistoricalDraft={id:number;occurredOn:string;amount:number;label:string;category:string};
export function splitLegacyExpenses(incoming:unknown[],previous:unknown[],now=new Date()) {
  const ids = new Set(previous.filter(isExpenseRecord).map(row=>row.id));
  const staged:HistoricalDraft[]=[];
  const stagedIds=new Set<number>();
  const regular:unknown[]=[];
  for(const row of incoming) {
    if(!isExpenseRecord(row)||ids.has(row.id)) { regular.push(row);continue; }
    const occurredOn=typeof row.createdAt==="string" && Number.isFinite(Date.parse(row.createdAt))
      ? expenseDay(shopDay(new Date(row.createdAt)),now) : null;
    if(!occurredOn) {regular.push(row);continue;}
    const {amount,label,category}=row as {amount?:unknown;label?:unknown;category?:unknown};
    if(!validExpenseAmounts(amount)||typeof label!=="string"||label.trim()===""||label.length>160||!isExpenseCategory(category))return null;
    if(stagedIds.has(row.id))return null;
    stagedIds.add(row.id);
    staged.push({id:row.id,occurredOn,amount,label,category});
  }
  return legacyExpenseDatesAllowed(regular,previous,now)?{regular,staged}:null;
}
