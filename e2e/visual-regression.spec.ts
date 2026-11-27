import { test, expect } from "@playwright/test";
import { addProduct, openView, prepareE2EPage, prepareStableVisuals, registerAndCreateShop, sellProduct, waitForLocalPreviewReset } from "./helpers/barafor";

test("références visuelles mobiles des écrans critiques", async ({ page }) => {
  await prepareE2EPage(page);
  await page.goto("/connexion?mode=register");
  await waitForLocalPreviewReset(page);
  await prepareStableVisuals(page);
  await expect(page).toHaveScreenshot("01-inscription.png", { fullPage: true });

  await registerAndCreateShop(page, "visual-path@barafor.test", "Boutique Visuelle");
  await prepareStableVisuals(page);
  await expect(page).toHaveScreenshot("02-tableau-de-bord.png", { mask: [page.locator(".topbar .eyebrow")] });

  await addProduct(page, "Savon visuel");
  await openView(page, "Caisse", "Ouvrir la caisse");
  await prepareStableVisuals(page);
  await expect(page).toHaveScreenshot("03-caisse.png", { fullPage: true, mask: [page.locator(".topbar .eyebrow")] });

  await page.getByRole("button", { name: /Savon visuel.*Ajouter au panier/ }).click();
  await page.getByRole("button", { name: "Modifier le prix de vente de Savon visuel" }).click();
  await page.getByLabel("Nouveau prix de vente de Savon visuel").fill("1200");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByText("Prix négocié")).toBeVisible();
  await expect(page).toHaveScreenshot("03b-panier-prix-negocie.png", { fullPage: true, mask: [page.locator(".topbar .eyebrow")] });

  const receipt = await sellProduct(page, "Savon visuel", 1200, true);
  await prepareStableVisuals(page);
  await expect(page.locator(".toast")).toBeHidden();
  await expect(page).toHaveScreenshot("04-recu.png", { fullPage: true, mask: [page.locator(".topbar .eyebrow"), receipt.locator(".receipt-ticket-id"), receipt.locator(".receipt-qr img")] });
});
