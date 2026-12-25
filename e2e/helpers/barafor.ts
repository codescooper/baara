import { expect, type Page } from "@playwright/test";

export const TEST_PASSWORD = "Barafor-E2E-2026!";

export async function prepareE2EPage(page: Page) {
  await page.context().addInitScript(() => {
    try {
      window.sessionStorage.setItem("baara-e2e-session", "true");
      if (!window.sessionStorage.getItem("baara-e2e-storage-cleared")) {
        window.localStorage.clear();
        window.sessionStorage.setItem("baara-e2e-storage-cleared", "true");
      }
    } catch {
      // about:blank et certaines réponses techniques n'exposent pas de stockage.
    }
  });
}

export async function waitForLocalPreviewReset(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(200);
}

export async function dismissGuide(page: Page) {
  const guide = page.locator(".feature-guide-backdrop");
  await guide.waitFor({ state: "visible", timeout: 2_500 }).catch(() => undefined);
  if (await guide.isVisible().catch(() => false)) {
    await guide.getByRole("button", { name: "Passer le tutoriel" }).click();
    await guide.waitFor({ state: "hidden" });
  }
}

export async function registerAndCreateShop(page: Page, email: string, shopName: string, model?: string) {
  await prepareE2EPage(page);
  await page.goto("/connexion?mode=register");
  await waitForLocalPreviewReset(page);
  await page.getByLabel("Nom complet").fill("Testeur Parcours Critique");
  await page.getByLabel("Code d’invitation bêta").fill("E2E-SANS-INVITATION");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(TEST_PASSWORD);
  await page.getByLabel("Confirmer le mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL(/\/boutique/, { timeout: 20_000 });

  await expect(page.getByRole("heading", { name: "Commençons par votre boutique" })).toBeVisible();
  await page.getByLabel("Nom de la boutique").fill(shopName);
  if (model) await page.getByLabel("Modèle d’établissement").selectOption({ label: model });
  await page.getByRole("button", { name: "Continuer →" }).click();
  await page.getByRole("button", { name: "Créer ma boutique →" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Bonjour.*${shopName}`) })).toBeVisible();
  await dismissGuide(page);
}

export async function login(page: Page, email: string) {
  await prepareE2EPage(page);
  await page.goto("/connexion?return_to=%2Fboutique");
  await waitForLocalPreviewReset(page);
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(/\/boutique/, { timeout: 20_000 });
  await dismissGuide(page);
}

// The screens that are a tab of another menu entry.
const TAB_OF: Record<string, string> = { "Étiquettes QR": "Stock", "Dépenses": "Argent", "Crédits clients": "Argent", "Clôture et ventes": "Argent", Journal: "Plus", "Ma boutique": "Plus", Aide: "Plus" };

/** Opens a screen as a person does: the menu entry then its tab, or the phone's menu. */
export async function openView(page: Page, label: string, mobileLabel?: string) {
  const sidebar = page.getByRole("navigation", { name: "Navigation principale" });
  const bottom = page.getByRole("navigation", { name: "Navigation mobile" });
  await expect(sidebar.or(bottom).filter({ visible: true })).toBeVisible();
  if (await sidebar.isVisible()) {
    await sidebar.getByRole("button", { name: TAB_OF[label] ?? label, exact: true }).click();
    if (TAB_OF[label]) await page.locator("nav.section-tabs").getByRole("button", { name: label, exact: true }).click();
  } else if (mobileLabel || !TAB_OF[label]) {
    await bottom.getByRole("button", { name: mobileLabel ?? label, exact: true }).click();
  } else {
    await bottom.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: label, exact: true }).click();
  }
}

export async function addProduct(page: Page, name = "Cacao test") {
  await openView(page, "Stock");
  await page.getByRole("button", { name: /Ajouter (un|mon premier) produit/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un produit" });
  await dialog.getByLabel("Nom du produit").fill(name);
  await dialog.getByLabel(/Prix de vente/).fill("1500");
  await dialog.getByLabel(/Prix d’achat/).fill("900");
  await dialog.getByLabel("Quantité", { exact: true }).fill("5");
  await dialog.getByRole("button", { name: "Créer le produit" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

export async function sellProduct(page: Page, name = "Cacao test", negotiatedPrice?: number, alreadyInCart = false) {
  if (!alreadyInCart) {
    await openView(page, "Caisse", "Ouvrir la caisse");
    await page.getByRole("button", { name: new RegExp(`${name}.*Ajouter au panier`) }).click();
  }
  if (negotiatedPrice) {
    await page.getByRole("button", { name: `Modifier le prix de vente de ${name}` }).click();
    await page.getByLabel(`Nouveau prix de vente de ${name}`).fill(String(negotiatedPrice));
    await page.getByRole("button", { name: "Appliquer" }).click();
    await expect(page.getByText("Prix négocié")).toBeVisible();
  }
  await page.getByRole("button", { name: /Mobile/ }).click();
  const pricePattern = String(negotiatedPrice || 1500).split("").join("[^0-9]*");
  await page.getByRole("button", { name: new RegExp(`Confirmer.*${pricePattern}.*FCFA`) }).click();
  const receipt = page.getByRole("dialog", { name: "Aperçu du reçu thermique" });
  await expect(receipt).toBeVisible();
  await expect(receipt.getByText("Mobile money", { exact: true })).toBeVisible();
  await expect(receipt.getByText(new RegExp(`${pricePattern}.*FCFA`)).first()).toBeVisible();
  await expect(receipt.getByAltText("QR permanent de ce reçu")).toBeVisible();
  return receipt;
}

export async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document, `débordement horizontal: ${dimensions.document}px > ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
}

// The date in the top bar is masked in the screenshots, but its height still moved the whole
// page: a long day name (« dimanche 20 décembre 2026 ») wraps on a phone, a short one does
// not. It is kept to one line here so the references do not depend on the day of the run.
export async function prepareStableVisuals(page: Page) {
  await page.addStyleTag({ content: `nextjs-portal{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}.topbar .eyebrow{max-height:1lh!important;overflow:hidden!important}` });
}
