import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const baseUrl = "http://localhost:3010";
const outputDir = path.resolve("output", "investor-assets");
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "fr-FR",
  colorScheme: "light",
});

const page = await context.newPage();
await page.goto(`${baseUrl}/connexion?return_to=%2Fboutique`, { waitUntil: "networkidle" });
await page.getByLabel("Adresse e-mail").fill("demo-investisseur@barafor.local");
await page.getByLabel("Mot de passe").fill("Demo-Barafor-2026!");
await page.getByRole("button", { name: /Se connecter/i }).click();
await page.waitForURL(/\/boutique/, { timeout: 20_000 });

const cloudButton = page.getByRole("button", { name: "Charger la version du cloud" });
if (await cloudButton.isVisible().catch(() => false)) {
  await cloudButton.click();
  await page.waitForTimeout(800);
}

async function dismissGuide() {
  const guide = page.locator(".feature-guide-backdrop");
  await guide.waitFor({ state: "visible", timeout: 3_000 }).catch(() => {});
  if (await guide.isVisible().catch(() => false)) {
    await guide.getByRole("button", { name: "Passer le tutoriel" }).click();
    await guide.waitFor({ state: "hidden", timeout: 5_000 });
  }
}

await dismissGuide();

await page.addStyleTag({ content: `
  .setup-checklist, nextjs-portal { display: none !important; }
  .app-shell { min-height: 100vh !important; }
  body { background: #f6f4ed !important; }
` });

await page.locator(".hero-card").waitFor({ state: "visible" });
await page.screenshot({
  path: path.join(outputDir, "dashboard-mobile-real.png"),
  fullPage: false,
});

await page.getByRole("button", { name: "Ouvrir la caisse" }).click();
await page.waitForTimeout(600);
await dismissGuide();
await page.locator(".cashier-layout").waitFor({ state: "visible" });
await page.screenshot({
  path: path.join(outputDir, "caisse-mobile-real.png"),
  fullPage: false,
});

await browser.close();
console.log(outputDir);
