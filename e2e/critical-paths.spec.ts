import { test, expect } from "@playwright/test";
import { addProduct, login, registerAndCreateShop, sellProduct, TEST_PASSWORD } from "./helpers/barafor";

test("inscription, boutique, panier, paiement, reçu, reconnexion et GeniusPay", async ({ page }) => {
  const email = "critical-path@barafor.test";
  const shopName = "Boutique Parcours Critique";

  await registerAndCreateShop(page, email, shopName);
  await addProduct(page);
  const receipt = await sellProduct(page, "Cacao test", 1200);
  await receipt.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("Vente enregistrée")).toBeVisible();

  await page.waitForTimeout(1_500);
  await page.getByRole("button", { name: "Se déconnecter de la boutique" }).click();
  await page.waitForURL(/\/connexion/);
  await expect(page.getByText("Vous êtes bien déconnecté.")).toBeVisible();

  await login(page, email);
  await expect(page.getByText(shopName, { exact: true }).first()).toBeVisible();

  await page.goto("/abonnement");
  await page.getByRole("button", { name: "Activer avec GeniusPay" }).click();
  await page.waitForURL(/127\.0\.0\.1:3199\/checkout\/GP-E2E-/);
  await expect(page.getByRole("heading", { name: "Activation BARAFOR" })).toBeVisible();
  await expect(page.getByText("Aucun argent réel ne sera débité.")).toBeVisible();
  await page.getByRole("button", { name: "Simuler le paiement réussi" }).click();
  await page.waitForURL(/\/abonnement\?paiement=succes/);
  await expect(page.getByRole("heading", { name: "Votre boutique est active." })).toBeVisible();
  await expect(page.getByText("Boutique active", { exact: true })).toBeVisible();

  await page.evaluate(() => fetch("/api/auth/logout", { method: "POST" }));
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(`${TEST_PASSWORD}-incorrect`);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.locator(".auth-error")).toContainText(/incorrect|Connexion impossible/);
});
