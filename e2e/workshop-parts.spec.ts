import { expect,test } from "@playwright/test";
import { addProduct,expectNoHorizontalOverflow,openView,registerAndCreateShop } from "./helpers/barafor";

test("atelier : marque, modèles, pièces multicompatibles et stock unique", async ({ page,browser,baseURL })=>{
  test.setTimeout(120000);
  await registerAndCreateShop(page,"compatibilite@barafor.test","Atelier compatibilité","Atelier de réparation et vente électronique");
  await addProduct(page,"Pièce fictive multicompatible");
  await expect.poll(async()=>(await (await page.request.get("/api/sync")).json()).snapshot?.products?.[0]?.name).toBe("Pièce fictive multicompatible");
  await openView(page,"Accueil");
  const workshop=page.getByRole("link",{name:"Ouvrir l'atelier de réparation"});
  await expect(workshop).toBeVisible();
  await workshop.click();
  const deposit=page.locator("form").filter({has:page.getByRole("heading",{name:"Nouveau dépôt"})});
  const model=deposit.getByLabel("Modèle de l’appareil");
  await expect(model).toBeDisabled();
  await deposit.getByLabel("Marque de l’appareil").selectOption({label:"Apple"});
  await expect(model.locator("option").filter({hasText:"iPhone 13"}).first()).toBeAttached();
  await deposit.getByLabel("Marque de l’appareil").selectOption({label:"Samsung"});
  expect(await model.locator("option").allTextContents()).not.toContain("iPhone 13");
  await model.selectOption({label:"Galaxy A15 5G"});
  await expect(deposit.getByText(/Aucune compatibilité/)).toBeVisible();

  await page.getByText("Ajouter une marque ou un modèle absent",{exact:true}).click();
  await page.getByLabel("Nouvelle marque ou marque existante").fill("Marque fictive");
  await page.getByLabel("Nouveau modèle").fill("Appareil unique");
  await page.getByRole("button",{name:"Ajouter le modèle"}).click();
  await expect(model.locator("option:checked")).toHaveText("Appareil unique");

  await page.getByText("Configurer les pièces et leurs rangements",{exact:true}).click();
  const article=page.getByLabel("Article de stock");
  await article.selectOption({label:(await article.locator("option").allTextContents()).find(text=>text.includes("Pièce fictive"))!});
  await page.getByLabel("Rangement de la pièce").fill("Armoire B, tiroir 3");
  await page.getByLabel("Pièce : Marque de l’appareil").selectOption({label:"Samsung"});
  await page.getByLabel("Pièce : Modèle de l’appareil").selectOption({label:"Galaxy A15 5G"});
  await page.getByRole("button",{name:"Associer le modèle"}).click();
  await page.getByLabel("Pièce : Marque de l’appareil").selectOption({label:"Marque fictive"});
  await page.getByLabel("Pièce : Modèle de l’appareil").selectOption({label:"Appareil unique"});
  await page.getByRole("button",{name:"Associer le modèle"}).click();
  await page.getByRole("button",{name:"Enregistrer la pièce"}).click();
  await expect(deposit.getByText(/5 disponible.*Armoire B/)).toBeVisible();

  await deposit.getByLabel("Référence client").fill("REF-COMPAT");
  await deposit.getByLabel("Panne et état au dépôt").fill("Fiche de recette");
  await deposit.getByRole("button",{name:"Enregistrer le dépôt"}).click();
  await expect(page.getByRole("heading",{name:"Marque fictive Appareil unique"})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading",{name:"Marque fictive Appareil unique"})).toBeVisible();
  await deposit.getByLabel("Marque de l’appareil").selectOption({label:"Samsung"});
  await model.selectOption({label:"Galaxy A15 5G"});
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
