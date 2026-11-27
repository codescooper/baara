import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {LocalDatabase,migrate} from "../server/sqlite.ts";
import {claimSale,createCustomer,customers,issueSaleProof,linkRepair,verifyCustomer} from "../app/lib/customer-ledger.ts";

test("registre : attribution croisée refusée, justificatif privé à usage unique, réparations et achats unifiés",()=>{
  const db=new LocalDatabase(":memory:");
  try{
    migrate(db,"drizzle");
    const token=randomUUID(),otherToken=randomUUID(),repair=randomUUID();
    const sale=db.connection.prepare("INSERT INTO receipt_qr_catalog(qr_token, owner_id,receipt_id,shop_name,currency,total,payment_method,items_json,cancelled,created_at) VALUES(?,?,?,'Test','FCFA',500,'Espèces','[]',0,CURRENT_TIMESTAMP)");
    sale.run(token,"a","a-01");sale.run(otherToken,"b","b-01");
    db.connection.prepare("INSERT INTO bej_repairs(owner,id,token_hash,rev,payload,updated) VALUES(?,?,?,1,'{}',CURRENT_TIMESTAMP)").run("a",repair,"repair-token");
    assert.equal(db.connection.prepare("SELECT COUNT(*) AS n FROM customer_activity WHERE customer_id='guest'").get()?.n,3);
    const client=createCustomer(db,"a","admin-a","Client essai"," TEST@example.test ");
    const outsider=createCustomer(db,"b","admin-b","Client autre","test@example.test");
    assert.throws(()=>createCustomer(db,"a","admin-a","Doublon","test@example.test"));
    const secret=issueSaleProof(db,"a","seller-a",token);
    assert.match(secret,/^[\w-]{32}$/);
    assert.notEqual(db.connection.prepare("SELECT proof_hash FROM customer_activity WHERE record_id=?").get(token)?.proof_hash,secret);
    assert.throws(()=>issueSaleProof(db,"a","seller-a",token));
    assert.throws(()=>issueSaleProof(db,"b","seller-b",token));
    assert.throws(()=>claimSale(db,"a","admin-a",client,token));
    assert.throws(()=>claimSale(db,"a","admin-a",client,secret));
    assert.throws(()=>verifyCustomer(db,"a","admin-a",client,false));
    verifyCustomer(db,"a","admin-a",client,true);
    verifyCustomer(db,"b","admin-b",outsider,true);
    assert.throws(()=>claimSale(db,"b","admin-b",outsider,secret));
    claimSale(db,"a","admin-a",client,secret);
    assert.throws(()=>claimSale(db,"a","admin-a",client,secret));
    assert.throws(()=>linkRepair(db,"b","admin-b",outsider,repair,true));
    linkRepair(db,"a","admin-a",client,repair,true);
    assert.equal(customers(db,"a","essai")[0].purchases,1);
    assert.equal(customers(db,"a","test@")[0].repairs,1);
    assert.equal(customers(db,"b","")[0].purchases,0);
    db.connection.prepare("UPDATE receipt_qr_catalog SET cancelled=1 WHERE qr_token=?").run(token);
    assert.equal(customers(db,"a","")[0].purchases,0);
    const expired=issueSaleProof(db,"b","seller-b",otherToken);
    db.connection.prepare("UPDATE customer_activity SET proof_expires_at=datetime('now','-1 day') WHERE record_id=?").run(otherToken);
    assert.throws(()=>claimSale(db,"b","admin-b",outsider,expired));
    assert.equal(db.connection.prepare("SELECT count(*) n FROM customer_activity_audit WHERE action='sale_claimed'").get()?.n,1);
  }finally{db.close();}
});

test("compte client : activation privée, usage unique et session sans portée boutique",async()=>{
  const db=new LocalDatabase(":memory:");
  const {activateCustomer,issueCustomerActivation,loginCustomer,getCustomerSession,disconnectCustomer,customerPurchases}=await import("../app/lib/customer-accounts.ts");
  try{
    migrate(db,"drizzle");
    const customer=createCustomer(db,"a","owner-a","Client","client@example.test");
    await assert.rejects(issueCustomerActivation(db,"a","owner-a",customer,true));
    verifyCustomer(db,"a","owner-a",customer,true);
    await assert.rejects(issueCustomerActivation(db,"b","owner-b",customer,true));
    const one=await issueCustomerActivation(db,"a","owner-a",customer,true);
    const two=await issueCustomerActivation(db,"a","owner-a",customer,true);
    await assert.rejects(activateCustomer(db,customer,one.code,"mot-de-passe-fictif"));
    assert.notEqual(db.connection.prepare("SELECT activation_hash FROM customer_accounts WHERE customer_id=?").get(customer)?.activation_hash,two.code);
    const session=await activateCustomer(db,customer,two.code,"mot-de-passe-fictif");
    assert.equal((await getCustomerSession(db,session))?.owner_id,"a");
    assert.equal((await getCustomerSession(db,session))?.customer_id,customer);
    await assert.rejects(activateCustomer(db,customer,two.code,"mot-de-passe-fictif"));
    await assert.rejects(issueCustomerActivation(db,"a","owner-a",customer,true));
    await assert.rejects(loginCustomer(db,customer,"mauvais-mot-de-passe"));
    await disconnectCustomer(db,session);
    assert.equal(await getCustomerSession(db,session),null);
    assert.equal((await customerPurchases(db,"b",customer)).results.length,0);
    const after=await loginCustomer(db,customer,"mot-de-passe-fictif");
    assert.match(after,/^[A-Za-z0-9_-]{43}$/);
    assert.equal(db.connection.prepare("SELECT count(*) n FROM local_sessions").get()?.n,0);
    assert.equal(db.connection.prepare("SELECT count(*) n FROM local_users").get()?.n,0);
  }finally{db.close();}
});
