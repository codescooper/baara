import { expect, test } from "@playwright/test";
import { openView, registerAndCreateShop } from "./helpers/barafor";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNQaHCAIwbiOABqQw4B6N2gWgAAAABJRU5ErkJggg==", "base64");
test("stock : créer un produit avec photo et conserver l’image privée après rechargement", async ({ page, browser, baseURL }) => {
  await registerAndCreateShop(page, "photo-produit@barafor.test", "Boutique photo");
  await openView(page, "Stock");
  await page.getByRole("button", {name:/Ajouter (un|mon premier) produit/}).first().click();
  const dialog = page.getByRole("dialog", {name:"Ajouter un produit"});
  await dialog.getByLabel("Nom du produit").fill("Produit photo fictif");
  await dialog.getByLabel(/Prix de vente/).fill("2500");
  await dialog.getByLabel(/Prix d.achat/).fill("1000");
  await dialog.getByLabel("Quantité", {exact:true}).fill("4");
  await dialog.getByRole("button", {name:/Mettre une photo/}).click();
  await dialog.locator('input[type=file]').setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:png});
  await expect(dialog.getByAltText("Aperçu du produit")).toBeVisible();
  const upload = page.waitForResponse(response=>response.url().endsWith("/api/product-images")&&response.request().method()==="POST",{timeout:12000});
  await dialog.getByRole("button", {name:"Créer le produit"}).click();
  const posted = await upload;
  expect(posted.status(),await posted.text()).toBe(201);
  const imageUrl=(await posted.json()).imageUrl;
  expect(imageUrl).toMatch(/^\/api\/product-images\/[a-f0-9-]{36}$/);
  await expect(page.getByText("Produit photo fictif",{exact:true})).toBeVisible();
  const photo=await page.request.get(imageUrl);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toMatch(/^image\/(webp|png|jpeg)$/);
  expect((await photo.body()).length).toBeGreaterThan(0);
  await expect.poll(async()=>(await (await page.request.get("/api/sync")).json()).snapshot?.products?.[0]?.imageUrl).toBe(imageUrl);
  await page.reload();
  await expect(page.getByRole("navigation",{name:"Navigation principale"})).toBeVisible();
  await openView(page,"Stock");
  await expect(page.locator('img[src="'+imageUrl+'"]')).toHaveCount(1);
  const stranger=await browser.newContext({baseURL});
  try {
    expect((await stranger.request.get(imageUrl)).status()).toBe(401);
    const outside=await stranger.newPage();
    await registerAndCreateShop(outside,"autre-photo@barafor.test","Seconde boutique photo");
    expect((await stranger.request.get(imageUrl)).status()).toBe(404);
  } finally { await stranger.close(); }
});
