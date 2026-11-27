import { test, expect } from "@playwright/test";
import { TEST_PASSWORD } from "./helpers/barafor";

test("administration : les six vues restent lisibles et le formulaire Invitations est aligné", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/administration");
  await page.getByLabel("Adresse e-mail").fill("platform-admin@barafor.test");
  await page.getByLabel("Mot de passe", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Administration Barrafort" })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Administration" });
  const sections = [
    ["Activité", "Indicateurs"],
    ["Boutiques", "Demandes de correction"],
    ["Comptes", "Comptes"],
    ["Invitations", "100 dernières invitations"],
    ["Retours pilotes", "Retours des pilotes"],
    ["Dépenses passées", "Dépenses saisies après coup"],
  ] as const;
  const sample = "q".repeat(70);
  await page.route("**/api/feedback", async (route) => {
    await route.fulfill({ json: { feedback: [{ id: 500, status: "new", category: "Recette", message: sample, owner_email: sample + "@example.test", created_at: "2026-01-01 00:00:00" }], shops: 0, events: 0, activeUsers: 0 } });
  });
  for (const width of [1440, 749, 520, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [tab, heading] of sections) {
      const tabButton = nav.getByRole("button", { name: tab, exact: true });
      await tabButton.click();
      await expect(tabButton).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
      if (tab === "Retours pilotes") {
        await expect(page.getByLabel("Statut du retour")).toBeVisible();
        await expect(page.getByRole("button", { name: "Envoyer la réponse" })).toBeVisible();
      }
      const root = page.locator("main.platform");
      const sizes = await root.evaluate((node) => ({ root: node.scrollWidth, visible: node.clientWidth, page: document.documentElement.scrollWidth, viewport: window.innerWidth }));
      expect(sizes.root, `${tab} à ${width}px : conteneur`).toBeLessThanOrEqual(sizes.visible + 1);
      expect(sizes.page, `${tab} à ${width}px : page`).toBeLessThanOrEqual(sizes.viewport + 1);
    }
    await nav.getByRole("button", { name: "Invitations", exact: true }).click();
    const email = page.getByLabel("E-mail du testeur");
    const create = page.getByRole("button", { name: /Créer l[’']invitation/ });
    await expect(email).toBeVisible();
    await expect(create).toBeVisible();
    const form = page.locator(".platform-field-action").filter({ has: email });
    await expect(form).toHaveCSS("display", "grid");
    await expect.poll(() => form.evaluate((node, desktop) => {
      const field = node.querySelector("input")!.getBoundingClientRect();
      const action = node.querySelector("button")!.getBoundingClientRect();
      return desktop
        ? Math.abs(field.bottom - action.bottom) <= 1 && action.left - field.right > 6
        : action.top - field.bottom > 6 && Math.abs(action.width - field.width) <= 1;
    }, width > 520), {message: "Alignement du champ et du bouton à " + width + " px"}).toBe(true);
  }

  await page.getByLabel("E-mail du testeur").fill("admin-ergonomie@barafor.test");
  await page.getByLabel("E-mail du testeur").press("Tab");
  await expect(page.getByRole("button", { name: /Créer l[’']invitation/ })).toBeFocused();
  await page.keyboard.press("Enter");
  const result = page.locator(".platform-result");
  await expect(result.getByRole("heading", { name: /Code d[’']invitation/ })).toBeVisible();
  await expect(result.getByRole("button", { name: "Copier le code" })).toBeEnabled();
  await expect(result.locator("code")).not.toBeEmpty();
  const list = (await page.getByRole("heading", { name: "100 dernières invitations" }).boundingBox())!;
  const card = (await result.boundingBox())!;
  expect(card.y + card.height).toBeLessThan(list.y);
  await expect(page.getByText("admin-ergonomie@barafor.test", { exact: true }).last()).toBeVisible();
  await nav.getByRole("button", { name: "Activité", exact: true }).click();
  await expect(result).toHaveCount(0);
});
