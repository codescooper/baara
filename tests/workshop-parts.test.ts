import assert from "node:assert/strict";
import test from "node:test";
import { LocalDatabase, migrate } from "../server/sqlite.ts";
import { addModel, listModels, listParts, savePart } from "../app/lib/workshop-parts-store.ts";
import { compatibleParts, modelKey } from "../app/lib/workshop-models.ts";

test("une pièce dessert plusieurs modèles sans répliquer le stock, avec cloisonnement par boutique", () => {
  const db = new LocalDatabase(":memory:");
  try {
    migrate(db,"drizzle");
    migrate(db,"drizzle");
    const stock=[{id:42,name:"Pièce fictive",stock:5}];
    assert.equal(listModels(db,"a").filter(entry=>entry.brand==="Samsung").length,3);
    addModel(db,"a","  Samsung ","Modèle personnalisé");
    addModel(db,"a","samsung"," modèle  personnalisé ");
    const custom=modelKey("Samsung","Modèle personnalisé");
    const a15=modelKey("Samsung","Galaxy A15 5G");
    assert.equal(listModels(db,"a").filter(entry=>entry.id===custom).length,1);
    assert.equal(listModels(db,"b").some(entry=>entry.id===custom),false);
    const part={productId:42,location:"Armoire B / 03",models:[a15,custom,a15],revision:0};
    savePart(db,"a",stock,part);
    assert.equal(listParts(db,"a")[0].models.length,2);
    assert.equal(listParts(db,"b").length,0);
    assert.throws(()=>savePart(db,"b",stock,part),/absent du catalogue/);
    assert.throws(()=>savePart(db,"a",[],part),/absent du stock/);
    assert.throws(()=>savePart(db,"a",stock,part),/configuration a changé/);
    assert.equal(compatibleParts(stock,listParts(db,"a"),custom)[0].stock,5);
    assert.equal(compatibleParts(stock,listParts(db,"a"),a15)[0].stock,5);
    assert.equal(compatibleParts([],listParts(db,"a"),a15).length,0);
    assert.equal(compatibleParts(stock,listParts(db,"b"),a15).length,0);
    savePart(db,"a",stock,{...part,revision:1,location:"Bac C",models:[custom]});
    assert.equal(compatibleParts(stock,listParts(db,"a"),a15).length,0);
    assert.equal(compatibleParts([{...stock[0],stock:0}],listParts(db,"a"),custom)[0].stock,0);
  } finally { db.close(); }
});
