export type DeviceModel = { id: string; brand: string; model: string; category: "mobile" | "ordinateur" };
export type WorkshopProduct = { id: number; name: string; stock: number };
export type WorkshopPart = { productId: number; location: string; models: string[]; revision: number };

export function labelKey(text: string) {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");
}
export const modelKey = (brand: string, model: string) => JSON.stringify([labelKey(brand), labelKey(model)]);

export function compatibleParts(products: WorkshopProduct[], parts: WorkshopPart[], modelId: string) {
  const index = new Map(parts.filter(part => part.models.includes(modelId)).map(part => [part.productId, part]));
  return products.flatMap(product => {
    const part = index.get(product.id);
    return part ? [{ ...product, location: part.location }] : [];
  });
}
