import { expect, test } from "@playwright/test";
import { addProduct, registerAndCreateShop } from "./helpers/barafor";

test("stock : actions lisibles, quantité visible, correction traçable", async ({ page }) => {
  test.setTimeout(100_000);
  const label = "Article de recette avec un nom suffisamment long pour le stock";
  await page.setViewportSize({ width: 1920, height: 900 });
  await registerAndCreateShop(page, "stock-interface@barafor.test", "Stock ergonomie");
  await addProduct(page, label);
  const row = page.locator(".stock-table article").filter({ hasText: label });
  const adjust = row.getByRole("button", { name: "Ajuster le stock de " + label });
  const edit = row.getByRole("button", { name: "Modifier " + label });
  const remove = row.getByRole("button", { name: "Supprimer " + label });
  for (const width of [1920, 1120, 960, 760, 520, 390, 320]) {
    await page.setViewportSize({ width, height: 860 });
    await expect(adjust).toBeVisible();
    await expect(edit).toBeVisible();
    await expect(remove).toBeVisible();
    await expect(row.getByText("5 pièces")).toBeVisible();
    await expect(row.getByText("En stock")).toBeVisible();
    await expect.poll(() => row.evaluate((el) => {
      const button = el.querySelector<HTMLElement>(".stock-adjust-button")!;
      const text = button.lastElementChild!.getBoundingClientRect();
      const control = button.getBoundingClientRect();
      const actions = Array.from(el.querySelectorAll(".stock-actions button"), x => x.getBoundingClientRect());
      const container = el.getBoundingClientRect();
      return control.width >= 44 && control.height >= 44 &&
        text.left >= control.left && text.right <= control.right &&
        text.top >= control.top && text.bottom <= control.bottom &&
        actions.every(x => x.right <= container.right + 1 && x.left >= container.left - 1) &&
        actions.every((x,i) => actions.slice(i+1).every(y => x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top)) &&
        document.documentElement.scrollWidth <= window.innerWidth + 1;
    }), { message: "Boutons ou ligne rognés à " + width + " px" }).toBe(true);
  }
  await adjust.click();
  const dialog = page.getByRole("dialog", { name: "Ajuster " + label });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Correction de quantité").fill("-4");
  await dialog.getByLabel("Pourquoi cette correction ?").fill("Inventaire de recette");
  await dialog.getByRole("button", { name: "Enregistrer la correction" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row.getByText("1 pièce")).toBeVisible();
  await edit.click();
  const editDialog = page.getByRole("dialog");
  await expect(editDialog.getByLabel("Nom du produit")).toHaveValue(label);
  await editDialog.getByRole("button", { name: /Fermer/ }).click();
  const accepted = new Promise<boolean>(resolve => page.once("dialog", async d => {
    const valid = d.type() === "confirm";
    await d.dismiss();
    resolve(valid);
  }));
  await remove.click();
  expect(await accepted).toBe(true);
  await expect(row).toBeVisible();
});
