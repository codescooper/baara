import { expect,test } from "@playwright/test";
import { addProduct,expectNoHorizontalOverflow,openView,registerAndCreateShop } from "./helpers/barafor";

test("atelier : marque, modèles, pièces multicompatibles et stock unique", async ({ page,browser,baseURL })=>{
  test.setTimeout(120000);
  await registerAndCreateShop(page,"compatibilite@barafor.test","Atelier compatibilité","Atelier de réparation et vente électronique");
  await addProduct(page,"Pièce fictive multicompatible");
  await expect.poll(async()=>(await (await page.request.get("/api/sync")).json()).snapshot?.products?.[0]?.name).toBe("Pièce fictive multicompatible");
  await openView(page,"Atelier");
  await page.getByRole("button",{name:"Nouveau dépôt"}).click();
  const deposit=page.getByRole("dialog",{name:"Nouveau dépôt"});
  const brand=deposit.getByLabel("Marque de l’appareil");
  const model=deposit.getByLabel("Modèle de l’appareil");
  await expect(model).toBeDisabled();
  // Two kinds of devices: brands and models follow the chosen one.
  await expect(deposit.getByRole("radio",{name:/Mobile/})).toHaveAttribute("aria-checked","true");
  await brand.fill("Del");
  await expect(deposit.getByRole("option",{name:"Dell"})).toHaveCount(0);
  await deposit.getByRole("radio",{name:/Ordinateur/}).click();
  await brand.fill("Del");
  await deposit.getByRole("option",{name:"Dell"}).click();
  await model.fill("lat");
  await deposit.getByRole("option",{name:"Latitude"}).click();
  await expect(deposit.getByText("✓ Dell Latitude")).toBeVisible();
  await brand.fill("Apple");
  await model.fill("iphone");
  await expect(deposit.getByRole("option",{name:/iPhone/})).toHaveCount(0);
  await deposit.getByRole("radio",{name:/Mobile/}).click();
  await brand.fill("app");
  await deposit.getByRole("option",{name:"Apple"}).click();
  await model.fill("13 pro");
  await expect(deposit.getByRole("option",{name:"iPhone 13 Pro",exact:true})).toBeVisible();
  await brand.fill("Samsung");
  await model.fill("a15");
  await expect(deposit.getByRole("option",{name:/iPhone/})).toHaveCount(0);
  await deposit.getByRole("option",{name:"Galaxy A15 5G"}).click();
  await expect(deposit.getByText("✓ Samsung Galaxy A15 5G")).toBeVisible();
  await expect(deposit.getByText(/Aucune compatibilité/)).toBeVisible();

  // Missing brand and model: typed, then added in one tap from the suggestions.
  await brand.fill("Marque fictive");
  await model.fill("Appareil unique");
  await deposit.getByRole("button",{name:"+ Ajouter « Marque fictive Appareil unique »"}).click();
  await expect(deposit.getByText("✓ Marque fictive Appareil unique")).toBeVisible();

  // Closing a deposit already typed asks first.
  page.once("dialog",d=>d.accept());
  await deposit.getByRole("button",{name:"Fermer"}).click();
  await page.getByRole("button",{name:"Pièces et rangements"}).click();
  const article=page.getByLabel("Article de stock");
  await article.selectOption({label:(await article.locator("option").allTextContents()).find(text=>text.includes("Pièce fictive"))!});
  await page.getByLabel("Rangement de la pièce").fill("Armoire B, tiroir 3");
  for(const [b,m] of [["Samsung","Galaxy A15 5G"],["Marque fictive","Appareil unique"]]){
    await page.getByLabel("Pièce : Marque de l’appareil").fill(b);
    await page.getByLabel("Pièce : Modèle de l’appareil").fill(m);
    await page.getByRole("option",{name:m,exact:true}).click();
    await page.getByRole("button",{name:"Associer le modèle"}).click();
  }
  await page.getByRole("button",{name:"Enregistrer la pièce"}).click();
  const parts=page.getByRole("dialog",{name:"Pièces et rangements"});
  await expect(parts.getByText("Compatibilités et rangement enregistrés.")).toBeVisible();
  await parts.getByRole("button",{name:"Fermer"}).click();
  await page.getByRole("button",{name:"Nouveau dépôt"}).click();
  await brand.fill("Marque fictive");
  await model.fill("Appareil unique");
  await deposit.getByRole("option",{name:"Appareil unique",exact:true}).click();
  await expect(deposit.getByText(/5 disponible.*Armoire B/)).toBeVisible();

  await deposit.getByLabel("Référence client").fill("REF-COMPAT");
  await deposit.getByLabel("Panne et état au dépôt").fill("Fiche de recette");
  await deposit.getByRole("button",{name:"Enregistrer le dépôt"}).click();
  await expect(page.getByRole("dialog",{name:"Marque fictive Appareil unique"})).toBeVisible();
  await page.reload();
  await page.locator(".bej-row").filter({hasText:"Marque fictive Appareil unique"}).click();
  const dossier=page.getByRole("dialog",{name:"Marque fictive Appareil unique"});
  await expect(dossier.getByText(/5 disponible.*Armoire B/)).toBeVisible();
  await dossier.getByRole("button",{name:"Fermer"}).click();
  await page.getByRole("button",{name:"Nouveau dépôt"}).click();
  await brand.fill("Samsung");
  await model.fill("Galaxy A15 5G");
  await expect(deposit.getByText(/5 disponible.*Armoire B/)).toHaveCount(1);
  const snapshot=(await (await page.request.get("/api/sync")).json()).snapshot;
  expect(snapshot.products).toHaveLength(1);
  expect(snapshot.products[0].stock).toBe(5);
  await page.setViewportSize({width:390,height:844});
  await expectNoHorizontalOverflow(page);

  const stranger=await browser.newContext({baseURL});
  try {
    const outsider=await stranger.newPage();
    await registerAndCreateShop(outsider,"autre-compatibilite@barafor.test","Atelier indépendant","Atelier de réparation et vente électronique");
    await expect.poll(async()=>(await outsider.request.get("/api/bej-reparations?catalog=1")).status()).toBe(200);
    const other=await (await outsider.request.get("/api/bej-reparations?catalog=1")).json();
    expect(other.models.some((item:{brand:string})=>item.brand==="Marque fictive")).toBe(false);
    expect(other.parts).toHaveLength(0);
    expect(other.repairs).toHaveLength(0);
  } finally { await stranger.close(); }
});
