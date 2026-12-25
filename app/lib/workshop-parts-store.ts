import type { LocalDatabase } from "../../server/sqlite.ts";
import { RepairError } from "./bej-repairs.ts";
import { modelKey, type DeviceModel, type WorkshopPart, type WorkshopProduct } from "./workshop-models.ts";
import { COMPUTER_CATALOG, DEVICE_CATALOG, isDeviceCategory } from "./device-catalog.ts";

const defaults: DeviceModel[] = [
  ...DEVICE_CATALOG.flatMap(([brand, names]) => names.map(model => ({ brand, model, id: modelKey(brand, model), category: "mobile" as const }))),
  ...COMPUTER_CATALOG.flatMap(([brand, names]) => names.map(model => ({ brand, model, id: modelKey(brand, model), category: "ordinateur" as const }))),
];
export function listModels(db: LocalDatabase, owner: string): DeviceModel[] {
  const own = db.connection.prepare("SELECT model_id AS id,brand,model,category FROM workshop_models WHERE owner_id=?").all(owner) as DeviceModel[];
  // A model the shop added before it entered the built-in catalogue is listed once.
  const ids = new Set(defaults.map(row => row.id));
  return [...defaults, ...own.filter(row => !ids.has(row.id))].sort((a, b) => a.brand.localeCompare(b.brand, "fr") || a.model.localeCompare(b.model, "fr", { numeric: true }));
}

function label(raw: unknown, name: string, min: number, max: number) {
  if (typeof raw !== "string" || /[\u0000-\u001f\u007f-\u009f]/u.test(raw)) throw new RepairError(400, name + " : valeur invalide.");
  const value = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (value.length < min || value.length > max) throw new RepairError(400, name + " : valeur invalide.");
  return value;
}
export function addModel(db: LocalDatabase, owner: string, rawBrand: unknown, rawModel: unknown, rawCategory: unknown = "mobile") {
  if (!isDeviceCategory(rawCategory)) throw new RepairError(400, "Catégorie : choisissez Mobile ou Ordinateur.");
  const brand = label(rawBrand, "Marque", 1, 60);
  const model = label(rawModel, "Modèle", 1, 80);
  const id = modelKey(brand, model);
  if (listModels(db, owner).some(row => row.id === id)) return;
  const result = db.connection.prepare(`INSERT OR IGNORE INTO workshop_models(owner_id,model_id,brand,model,category)
    SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM workshop_models WHERE owner_id=?) < 500`).run(owner, id, brand, model, rawCategory, owner);
  if (result.changes !== 1 && !listModels(db, owner).some(row => row.id === id)) throw new RepairError(409, "Limite de 500 modèles ajoutés atteinte.");
}
type PartRow = { productId: number; location: string; modelJson: string; revision: number };
export function listParts(db: LocalDatabase, owner: string): WorkshopPart[] {
  const rows = db.connection.prepare("SELECT product_id AS productId,location, models_json AS modelJson,revision FROM workshop_parts WHERE owner_id=?").all(owner) as PartRow[];
  return rows.map(({ modelJson, ...part }) => ({...part, models: JSON.parse(modelJson) as string[]}));
}
export function savePart(db: LocalDatabase, owner: string, products: WorkshopProduct[], body: Record<string, unknown>) {
  const { productId, revision } = body;
  if (typeof productId !== "number" || !Number.isSafeInteger(productId) || !products.some(item => item.id === productId)) throw new RepairError(404, "Article absent du stock synchronisé.");
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) throw new RepairError(400, "Version de la pièce invalide.");
  if (!Array.isArray(body.models) || body.models.length > 30 || body.models.some(id => typeof id !== "string")) throw new RepairError(400, "Choisissez au plus 30 modèles.");
  const models = [...new Set(body.models as string[])].sort();
  const known = new Set(listModels(db, owner).map(row => row.id));
  if (models.some(id => !known.has(id))) throw new RepairError(400, "Modèle absent du catalogue de cette boutique.");
  const location = label(body.location, "Rangement", 0, 100);
  const data = JSON.stringify(models);
  const changes = revision === 0
    ? db.connection.prepare(`INSERT OR IGNORE INTO workshop_parts(owner_id,product_id,location,models_json,revision)
        SELECT ?,?,?,?,1 WHERE (SELECT COUNT(*) FROM workshop_parts WHERE owner_id=?) < 1000`).run(owner, productId, location, data, owner)
    : db.connection.prepare("UPDATE workshop_parts SET location=?,models_json=?,revision=revision+1 WHERE owner_id=? AND product_id=? AND revision=?").run(location, data, owner, productId, revision);
  if (changes.changes !== 1) throw new RepairError(409, "Cette configuration a changé, ou la limite de pièces est atteinte. Actualisez le stock.");
}
