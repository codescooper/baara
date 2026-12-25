import { test, expect } from "@playwright/test";
import { addProduct, dismissGuide, login, openView, registerAndCreateShop, sellProduct } from "./helpers/barafor";

type Snapshot = { snapshot: null | { sales: Array<{ id: string }>; products: Array<{ name: string; stock: number }> } };

test("deux téléphones de la même boutique vendent sans conflit : les deux ventes et le stock sont gardés", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const email = "deux-telephones@barafor.test";
  await registerAndCreateShop(page, email, "Boutique deux téléphones");
  await addProduct(page, "Riz test");

  const secondContext = await browser.newContext({ baseURL });
  const second = await secondContext.newPage();
  await login(second, email);

  // Phone A sells first and saves; phone B still holds the older copy of the shop.
  const first = await sellProduct(page, "Riz test");
  await first.getByRole("button", { name: "Terminer" }).click();
  await expect.poll(async () => ((await (await page.request.get("/api/sync")).json()) as Snapshot).snapshot?.sales.length, { timeout: 20_000 }).toBe(1);

  const other = await sellProduct(second, "Riz test");
  await other.getByRole("button", { name: "Terminer" }).click();

  // No "choose a version" screen: both sales are merged on the server.
  await expect.poll(async () => {
    const data = (await (await second.request.get("/api/sync")).json()) as Snapshot;
    return [data.snapshot?.sales.length, data.snapshot?.products.find((p) => p.name === "Riz test")?.stock];
  }, { timeout: 30_000 }).toEqual([2, 3]);
  await expect(second.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  // Phone A picks up phone B's sale when it comes back to the app.
  await page.reload();
  await expect(page.getByRole("button", { name: /Caisse$/ })).toBeVisible({ timeout: 20_000 });
  await openView(page, "Caisse", "Ouvrir la caisse");
  await expect(page.getByText("3 en stock").first()).toBeVisible({ timeout: 20_000 });
  await secondContext.close();
});

test("sans réseau au démarrage, la boutique s'ouvre depuis le téléphone et la vente part au retour du réseau", async ({ page }) => {
  test.setTimeout(120_000);
  const shopName = "Boutique hors ligne";
  await registerAndCreateShop(page, "demarrage-hors-ligne@barafor.test", shopName);
  await addProduct(page, "Mil test");
  await expect.poll(async () => ((await (await page.request.get("/api/sync")).json()) as Snapshot).snapshot?.products.length, { timeout: 20_000 }).toBe(1);

  // The server cannot be reached: the shop must open from this phone's copy.
  await page.route("**/api/sync", (route) => route.abort("internetdisconnected"));
  await page.reload();
  await expect(page.getByRole("heading", { name: new RegExp(`Bonjour.*${shopName}`) })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Commençons par votre boutique" })).toHaveCount(0);
  const receipt = await sellProduct(page, "Mil test");
  await receipt.getByRole("button", { name: "Terminer" }).click();

  // Network back: the sale made offline reaches the server without a reload.
  await page.unroute("**/api/sync");
  await expect.poll(async () => ((await (await page.request.get("/api/sync")).json()) as Snapshot).snapshot?.sales.length, { timeout: 60_000 }).toBe(1);
});

test("un onglet resté sur une ancienne copie n'efface pas ce qu'un autre onglet a ajouté", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const email = "deux-onglets@barafor.test";
  await registerAndCreateShop(page, email, "Boutique deux onglets");
  await addProduct(page, "Riz test");
  await expect.poll(async () => ((await (await page.request.get("/api/sync")).json()) as Snapshot).snapshot?.products.length, { timeout: 20_000 }).toBe(1);

  // Second tab of the same browser: it shares this browser's storage, and adds a product.
  const tab = await page.context().newPage();
  await tab.goto(`${baseURL}/boutique`);
  await expect(tab.getByRole("button", { name: /Caisse$/ })).toBeVisible({ timeout: 20_000 });
  await dismissGuide(tab);
  await addProduct(tab, "Mil test");
  await expect.poll(async () => ((await (await tab.request.get("/api/sync")).json()) as Snapshot).snapshot?.products.map((p) => p.name).sort(), { timeout: 20_000 }).toEqual(["Mil test", "Riz test"]);

  // The first tab still shows the older copy (one product) and sells: its save meets the
  // newer server copy and must merge with it, not treat "Mil test" as deleted here.
  const receipt = await sellProduct(page, "Riz test");
  await receipt.getByRole("button", { name: "Terminer" }).click();
  await expect.poll(async () => {
    const data = (await (await page.request.get("/api/sync")).json()) as Snapshot;
    return [data.snapshot?.sales.length, data.snapshot?.products.map((p) => p.name).sort()];
  }, { timeout: 30_000 }).toEqual([1, ["Mil test", "Riz test"]]);
  await page.waitForTimeout(2_000);
  const after = (await (await page.request.get("/api/sync")).json()) as Snapshot;
  expect(after.snapshot?.products.map((p) => p.name).sort()).toEqual(["Mil test", "Riz test"]);
  expect(after.snapshot?.sales.length).toBe(1);
  // The other tab, now the stale one, must not erase the sale in turn.
  await addProduct(tab, "Sucre test");
  await expect.poll(async () => {
    const data = (await (await tab.request.get("/api/sync")).json()) as Snapshot;
    return [data.snapshot?.sales.length, data.snapshot?.products.map((p) => p.name).sort()];
  }, { timeout: 30_000 }).toEqual([1, ["Mil test", "Riz test", "Sucre test"]]);
  await tab.close();
});
