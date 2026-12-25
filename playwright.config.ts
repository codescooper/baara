import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const localChannel = process.env.CI ? undefined : (process.env.PLAYWRIGHT_CHANNEL || "chrome");

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // Chromium rasterise les mêmes glyphes différemment sous Windows et Linux.
      // Les dimensions restent strictes ; 4 % absorbe uniquement l'anticrénelage
      // tout en continuant à détecter un déplacement ou un chevauchement réel.
      maxDiffPixelRatio: 0.04,
      threshold: 0.25,
    },
  },
  reporter: [["line"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}{ext}",
  use: {
    baseURL,
    channel: localChannel,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    locale: "fr-FR",
    timezoneId: "Africa/Abidjan",
  },
  webServer: [
    {
      command: "node scripts/fake-geniuspay.mjs",
      url: "http://127.0.0.1:3199/health",
      timeout: 30_000,
      reuseExistingServer: false,
    },
    {
      command: "node scripts/start-e2e.mjs",
      url: `${baseURL}/api/health`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
  projects: [
    {
      name: "critical-chromium",
      testMatch: /(?:critical-paths|multi-device|admin-dashboard|customer-registry|labels-print|stock-layout|product-images|workshop-parts|workshop-inspections|qr-scanner)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], channel: localChannel },
    },
    {
      name: "visual-mobile",
      testMatch: /visual-regression\.spec\.ts/,
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        channel: localChannel,
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "mobile-3g",
      testMatch: /real-conditions\.spec\.ts/,
      use: {
        channel: localChannel,
        viewport: { width: 360, height: 640 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
        userAgent: "Mozilla/5.0 (Linux; Android 8.1; Moto G (5) Build/OPM7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
      },
    },
  ],
});
