"use client";

import { readApiJson } from "./http";

const MAX_SIDE = 900;

export async function prepareProductImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez une photo valide.");
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("Cette photo ne peut pas être lue. Essayez une photo JPG ou PNG.");
  const ratio = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", .82));
  if (!blob) throw new Error("La photo n’a pas pu être préparée.");
  return blob;
}

export async function uploadProductImage(file: File): Promise<string> {
  const blob = await prepareProductImage(file);
  const data = new FormData();
  data.append("photo", blob, "produit.webp");
  const response = await fetch("/api/product-images", { method: "POST", body: data });
  const result = await readApiJson<{ imageUrl: string }>(response, "Impossible d’enregistrer la photo.");
  return result.imageUrl;
}

export function deleteProductImage(imageUrl?: string) {
  if (!imageUrl?.startsWith("/api/product-images/")) return Promise.resolve();
  return fetch(imageUrl, { method: "DELETE" }).then(() => undefined).catch(() => undefined);
}
