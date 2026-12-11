import { test } from "node:test";
import assert from "node:assert/strict";
import { DEVICE_CATALOG } from "../app/lib/device-catalog.ts";
import { modelKey } from "../app/lib/workshop-models.ts";

test("catalogue atelier — marques courantes présentes, sans doublon", () => {
  const brands = DEVICE_CATALOG.map(([brand]) => brand);
  for (const brand of ["Apple", "Samsung", "Tecno", "Infinix", "itel", "Xiaomi", "Huawei", "Oppo", "Nokia", "HP", "Lenovo"]) assert.ok(brands.includes(brand), brand);
  const ids = DEVICE_CATALOG.flatMap(([brand, models]) => models.map((model) => modelKey(brand, model)));
  assert.equal(new Set(ids).size, ids.length, "chaque modèle n'apparaît qu'une fois");
  assert.ok(ids.length > 300);
});

test("catalogue atelier — les anciens modèles gardent leur identifiant (pièces déjà associées)", () => {
  const ids = new Set(DEVICE_CATALOG.flatMap(([brand, models]) => models.map((model) => modelKey(brand, model))));
  for (const model of ["iPhone 11", "iPhone 11 Pro", "iPhone 12", "iPhone 12 mini", "iPhone 13", "iPhone 13 Pro", "iPhone 14", "iPhone 15", "iPhone 16"]) assert.ok(ids.has(modelKey("Apple", model)), model);
  for (const model of ["Galaxy A14 5G", "Galaxy A15 5G", "Galaxy A16 5G"]) assert.ok(ids.has(modelKey("Samsung", model)), model);
});
