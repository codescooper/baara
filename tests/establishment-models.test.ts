import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changeRepair, openRepair, publicRepair } from "../app/lib/bej-repairs.ts";
import { LocalDatabase, migrate } from "../server/sqlite.ts";
import { parseBackup } from "../app/lib/backup.ts";
import { electronicsActivity, isElectronicsWorkshop } from "../app/lib/establishment-models.ts";

test("modeles : ancien format d’activite et QR independants de la table atelier", async () => {
  const shop = { name:"Commerce test", country:"CI", currency:"FCFA", language:"fr", activity:"Commerce" };
  const old = { format:"baara-backup", version:1, shop, products:[{id:1, name:"Produit test", emoji:"P", price:1000, cost:500, stock:2, min:1, unit:"pièce", qrId:"qr-ancien-test"}], receipts:[], sales:[], credits:[], expenses:[] };
  assert.equal(parseBackup(JSON.stringify(old)).shop?.activity, "Commerce");
  assert.equal(isElectronicsWorkshop(shop.activity), false);
  assert.equal(isElectronicsWorkshop(electronicsActivity), true);
  const db = new LocalDatabase(":memory:");
  const previous = mkdtempSync(join(tmpdir(), "barafor-legacy-"));
  try {
    const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json","utf8"));
    journal.entries = journal.entries.slice(0,-1);
    mkdirSync(join(previous,"meta"));
    writeFileSync(join(previous,"meta","_journal.json"),JSON.stringify(journal));
    for (const entry of journal.entries) copyFileSync(join("drizzle",entry.tag+".sql"),join(previous,entry.tag+".sql"));
    migrate(db, previous);
    await db.prepare("INSERT INTO user_snapshots(owner_id,owner_email,payload) VALUES(?,?,?)")
      .bind("old", "old@example.test", JSON.stringify(old)).run();
    migrate(db, "drizzle");
    assert.equal((await db.prepare("SELECT payload FROM user_snapshots WHERE owner_id = ?")
      .bind("old").first<{payload:string}>())?.payload, JSON.stringify(old));
    assert.deepEqual((await db.prepare("SELECT * FROM bej_repairs").all()).results, []);
  } finally { db.close(); rmSync(previous,{recursive:true,force:true}); }
});
test("atelier : pièces, conflit de révision, idempotence, suivi sans données privées", () => {
  const id = (n:number) => "00000000-0000-0000-0000-" + String(n).padStart(12,"0");
  const at = "2026-11-27T16:00:00Z";
  const r = openRepair({ id:id(1), device:"Smartphone", issue:"Écran cassé", customer:"CLIENT-TEST-1" }, "fixture", "A", at);
  const diagnostic = { command:id(2), rev:1, status:"diagnostic" };
  let cur = changeRepair(r,diagnostic,"A",at);
  assert.equal(changeRepair(cur,diagnostic,"A",at),cur);
  assert.throws(() => changeRepair(cur,{command:id(3),rev:1,status:"devis",amount:18000},"A",at));
  let count=4;
  const update = (status:string, note="", amount?:number) => {
    cur=changeRepair(cur,{command:id(count++),rev:cur.rev,status,note,amount},"A",at);
  };
  update("devis","",18000);
  update("accepte");
  update("piece");
  update("commande","CMD-TEST-1");
  assert.throws(() => update("reparation"));
  update("pieceRecue","REC-TEST-1");
  update("reparation");
  update("controle");
  update("pret");
  assert.throws(() => update("restitue","",17000));
  update("restitue","",18000);
  assert.equal(cur.paid,18000);
  assert.deepEqual(Object.keys(publicRepair(cur)).sort(),["status","updated"]);
});
