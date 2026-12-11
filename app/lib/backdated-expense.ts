import { EXPENSE_CATEGORIES } from "./utils.ts";
import { dayIn, DEFAULT_TIME_ZONE } from "./shop-time.ts";

/** The shop's calendar day, in its country's time zone (AUDIT P1-12). */
export const shopDay = (date = new Date(), timeZone = DEFAULT_TIME_ZONE) => dayIn(date, timeZone);
export const expenseDay = (raw: unknown, now = new Date(), timeZone = DEFAULT_TIME_ZONE) => {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < "2000-01-01" || raw >= shopDay(now, timeZone)) return null;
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

export function legacyExpenseDatesAllowed(incoming:unknown,previous:unknown,now=new Date(),timeZone=DEFAULT_TIME_ZONE) {
  if(incoming===undefined)return true;
  if(!Array.isArray(incoming))return false;
  const dates=new Map((Array.isArray(previous)?previous:[]).filter(isExpenseRecord).map(row=>[row.id,row.createdAt]));
  const ids=new Set<number>();
  return incoming.every(row=>{
    if(!isExpenseRecord(row)||ids.has(row.id))return false;
    ids.add(row.id);
    if(dates.has(row.id))return dates.get(row.id)===row.createdAt;
    return typeof row.createdAt==="string" && Number.isFinite(Date.parse(row.createdAt)) &&
      Date.parse(row.createdAt)<=now.getTime()+120000 && shopDay(new Date(row.createdAt),timeZone)===shopDay(now,timeZone);
  });
}


type HistoricalDraft={id:number;occurredOn:string;amount:number;label:string;category:string};
// The server keeps the date it first saw for an expense, and dates a new expense from a
// phone whose clock runs ahead with its own clock: one wrong phone clock must not block
// the whole shop's synchronisation.
function serverDated(row:unknown,stored:Map<number,unknown>,now:Date) {
  if(!isExpenseRecord(row))return row;
  if(stored.has(row.id))return {...row,createdAt:stored.get(row.id)};
  const at=typeof row.createdAt==="string"?Date.parse(row.createdAt):NaN;
  return Number.isFinite(at)&&at>now.getTime()+120000?{...row,createdAt:now.toISOString()}:row;
}

export function splitLegacyExpenses(incoming:unknown[],previous:unknown[],now=new Date(),timeZone=DEFAULT_TIME_ZONE) {
  const stored = new Map(previous.filter(isExpenseRecord).map(row=>[row.id,row.createdAt] as [number,unknown]));
  const ids = new Set(stored.keys());
  const staged:HistoricalDraft[]=[];
  const stagedIds=new Set<number>();
  const regular:unknown[]=[];
  for(const raw of incoming) {
    const row=serverDated(raw,stored,now);
    if(!isExpenseRecord(row)||ids.has(row.id)) { regular.push(row);continue; }
    const occurredOn=typeof row.createdAt==="string" && Number.isFinite(Date.parse(row.createdAt))
      ? expenseDay(shopDay(new Date(row.createdAt),timeZone),now,timeZone) : null;
    if(!occurredOn) {regular.push(row);continue;}
    const {amount,label,category}=row as {amount?:unknown;label?:unknown;category?:unknown};
    if(!validExpenseAmounts(amount)||typeof label!=="string"||label.trim()===""||label.length>160||!isExpenseCategory(category))return null;
    if(stagedIds.has(row.id))return null;
    stagedIds.add(row.id);
    staged.push({id:row.id,occurredOn,amount,label,category});
  }
  return legacyExpenseDatesAllowed(regular,previous,now)?{regular,staged}:null;
}
