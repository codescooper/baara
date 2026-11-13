import { test, expect } from "@playwright/test";
import { addProduct, expectNoHorizontalOverflow, openView, registerAndCreateShop } from "./helpers/barafor";

test("un ancien smartphone reste utilisable sur une connexion 3G lente", async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 94_000,
    uploadThroughput: 24_000,
    connectionType: "cellular3g",
  });

  const startedAt = Date.now();
  await registerAndCreateShop(page, "mobile-3g@barafor.test", "Boutique 3G");
  const elapsed = Date.now() - startedAt;
  expect(elapsed, "l’inscription et la création doivent finir en moins de 60 s sur le profil 3G").toBeLessThan(60_000);
  await expectNoHorizontalOverflow(page);

  await addProduct(page, "Chargeur négocié");
  await openView(page, "Caisse", "Ouvrir la caisse");
  await expect(page.getByRole("heading", { name: "Nouvelle vente" })).toBeVisible();
  await page.getByRole("button", { name: /Chargeur négocié.*Ajouter au panier/ }).click();
  await page.getByRole("button", { name: "Modifier le prix de vente de Chargeur négocié" }).click();
  await page.getByLabel("Nouveau prix de vente de Chargeur négocié").fill("1200");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByText("Prix négocié")).toBeVisible();
  await expect(page.getByRole("button", { name: /Confirmer.*1[^0-9]*2[^0-9]*0[^0-9]*0.*FCFA/ })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
