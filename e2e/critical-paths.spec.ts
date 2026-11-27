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

test("modèle électronique persistant, dépôt et suivi, autres boutiques inchangées", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = "atelier-electronique@barafor.test";
  await registerAndCreateShop(page, email, "Atelier fictif", "Atelier de réparation et vente électronique");
  const workshop = page.getByRole("link", { name: "Ouvrir l’atelier de réparation" });
  await expect(workshop).toBeVisible();
  await expect.poll(async () => {
    const data = await (await page.request.get("/api/sync")).json();
    return data.snapshot?.shop?.activity;
  }).toBe("Vente et réparation électronique");
  await page.reload();
  await expect(workshop).toBeVisible();
  await workshop.click();
  await expect(page.getByRole("heading", { name: "Nouveau dépôt" })).toBeVisible();
  await page.locator('input[name="device"]').fill("Smartphone test");
  await page.locator('input[name="customer"]').fill("REF-TEST");
  await page.locator('textarea[name="issue"]').fill("Écran à vérifier");
  await page.getByRole("button", { name: "Enregistrer le dépôt" }).click();
  await expect(page.getByText("Dépôt enregistré. Le code client est disponible.")).toBeVisible();
  const token = (await page.locator("article code").textContent())!;
  const visitor = await browser.newContext();
  const follow = await visitor.newPage();
  await follow.goto(new URL("/suivi", page.url()).toString());
  await follow.locator('input[name="token"]').fill(token);
  await follow.locator("form button[type=submit]").click();
  await expect(follow.locator(".bej-result")).toContainText("Appareil reçu");
  await expect(follow.getByText("REF-TEST")).toHaveCount(0);
  const storefront = await visitor.newPage();
  await registerAndCreateShop(storefront, "commerce-modele@barafor.test", "Commerce fictif");
  await expect(storefront.getByRole("link", { name: "Ouvrir l’atelier de réparation" })).toHaveCount(0);
  const denied = await storefront.request.get("/api/bej-reparations");
  expect(denied.status()).toBe(403);
  const unrelated = await browser.newContext();
  const other = await unrelated.newPage();
  await registerAndCreateShop(other, "deuxieme-atelier@barafor.test", "Second atelier", "Atelier de réparation et vente électronique");
  await expect.poll(async () => (await other.request.get("/api/bej-reparations")).status()).toBe(200);
  expect(await (await other.request.get("/api/bej-reparations")).json()).toEqual({ repairs: [] });
  await unrelated.close();
  await visitor.close();
});
