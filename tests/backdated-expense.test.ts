import assert from "node:assert/strict";
import test from "node:test";
import {expenseDay,legacyExpenseDatesAllowed,validExpenseAmounts} from "../app/lib/backdated-expense.ts";

test("la date de la dépense est une date Abidjan passée et réelle",()=>{
 const now=new Date("2024-03-01T00:00:00Z");
 assert.equal(expenseDay("2024-02-29",now),"2024-02-29");
 for(const invalid of ["2024-02-30","2024-03-01","2024-03-02","1999-12-31","2024-2-1","2024-02-29T00:00:00",null])assert.equal(expenseDay(invalid,now),null);
});
test("le montant est entier, positif et borné",()=>{
 assert.equal(validExpenseAmounts(1),true);
 assert.equal(validExpenseAmounts(1000000000),true);
 for(const invalid of [0,1.2,-1,1000000001,"200",Infinity])assert.equal(validExpenseAmounts(invalid),false);
});


test("une date passée ou remaniée ne peut pas passer par la sauvegarde ordinaire",()=>{
 const now=new Date("2024-03-01T15:00:00Z");
 const old={id:1,createdAt:"2024-02-29T08:00:00Z"},today={id:2,createdAt:"2024-03-01T10:00:00Z"};
 assert.equal(legacyExpenseDatesAllowed([old,today],[old],now),true);
 assert.equal(legacyExpenseDatesAllowed([old],[],now),false);
 assert.equal(legacyExpenseDatesAllowed([{...old,createdAt:today.createdAt}],[old],now),false);
 assert.equal(legacyExpenseDatesAllowed([today,today],[],now),false);
 assert.equal(legacyExpenseDatesAllowed([{id:3}],[],now),false);
});
