import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPUTER_CATALOG, DEVICE_CATALOG } from "../app/lib/device-catalog.ts";
import { LocalDatabase, migrate } from "../server/sqlite.ts";
import { addModel, listModels } from "../app/lib/workshop-parts-store.ts";
import { modelKey } from "../app/lib/workshop-models.ts";

test("catalogue atelier — marques courantes présentes, sans doublon", () => {
  const brands = [...DEVICE_CATALOG, ...COMPUTER_CATALOG].map(([brand]) => brand);
  for (const brand of ["Apple", "Samsung", "Tecno", "Infinix", "itel", "Xiaomi", "Huawei", "Oppo", "Nokia", "HP", "Lenovo"]) assert.ok(brands.includes(brand), brand);
  const ids = [...DEVICE_CATALOG, ...COMPUTER_CATALOG].flatMap(([brand, models]) => models.map((model) => modelKey(brand, model)));
  assert.equal(new Set(ids).size, ids.length, "chaque modèle n'apparaît qu'une fois, dans une seule catégorie");
  assert.ok(ids.length > 300);
});

test("catalogue atelier — les anciens modèles gardent leur identifiant (pièces déjà associées)", () => {
  const ids = new Set([...DEVICE_CATALOG, ...COMPUTER_CATALOG].flatMap(([brand, models]) => models.map((model) => modelKey(brand, model))));
  for (const model of ["iPhone 11", "iPhone 11 Pro", "iPhone 12", "iPhone 12 mini", "iPhone 13", "iPhone 13 Pro", "iPhone 14", "iPhone 15", "iPhone 16"]) assert.ok(ids.has(modelKey("Apple", model)), model);
  for (const model of ["Galaxy A14 5G", "Galaxy A15 5G", "Galaxy A16 5G"]) assert.ok(ids.has(modelKey("Samsung", model)), model);
});

test("catalogue atelier — deux catégories : mobile et ordinateur, modèles ajoutés compris", () => {
  const computers = new Set(COMPUTER_CATALOG.flatMap(([brand, models]) => models.map((model) => modelKey(brand, model))));
  for (const [brand, model] of [["HP", "Pavilion"], ["Dell", "Latitude"], ["Lenovo", "ThinkPad"], ["Apple", "MacBook Air"], ["Asus", "VivoBook"], ["Acer", "Aspire"]]) assert.ok(computers.has(modelKey(brand, model)), brand + " " + model);
  assert.ok(!DEVICE_CATALOG.some(([brand]) => ["HP", "Dell", "Acer", "Asus"].includes(brand)), "pas d'ordinateur dans les mobiles");
  const db = new LocalDatabase(":memory:");
  try {
    migrate(db, "drizzle");
    addModel(db, "a", "Marque fictive", "Portable X", "ordinateur");
    addModel(db, "a", "Marque fictive", "Téléphone Y");
    const own = listModels(db, "a").filter((row) => row.brand === "Marque fictive");
    assert.deepEqual(own.map((row) => [row.model, row.category]), [["Portable X", "ordinateur"], ["Téléphone Y", "mobile"]]);
    assert.throws(() => addModel(db, "a", "Marque fictive", "Z", "tablette"), /Mobile ou Ordinateur/);
    assert.equal(listModels(db, "a").find((row) => row.brand === "HP")?.category, "ordinateur");
    assert.equal(listModels(db, "a").find((row) => row.brand === "Tecno" && row.model === "Spark 10")?.category, "mobile");
  } finally { db.close(); }
});
