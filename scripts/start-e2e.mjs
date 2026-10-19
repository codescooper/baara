import { rmSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import process from "node:process";

const root = process.cwd();
const dataDir = resolve(root, "tmp", "e2e-data");
const expectedParent = resolve(root, "tmp");
if (!dataDir.startsWith(`${expectedParent}\\`) && !dataDir.startsWith(`${expectedParent}/`)) {
  throw new Error("Refus de nettoyer un dossier de test hors du workspace.");
}
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const env = {
  ...process.env,
  BAARA_DATA_DIR: dataDir,
  BAARA_MIGRATIONS_DIR: resolve(root, "drizzle"),
  BAARA_ALLOW_PLATFORM_AUTH: "false",
  BAARA_TRUST_PROXY_IP: "false",
  BAARA_BILLING_ENFORCED: "false",
  BAARA_PAYMENTS_ENABLED: "true",
  BAARA_BETA_INVITES_REQUIRED: "false",
  NEXT_PUBLIC_BAARA_BETA_MODE: "false",
  NEXT_PUBLIC_BAARA_E2E: "true",
  BAARA_PUBLIC_ORIGIN: "http://127.0.0.1:3100",
  NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN: "http://127.0.0.1:3100",
  NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: "false",
  GENIUSPAY_API_KEY: "e2e-api-key",
  GENIUSPAY_API_SECRET: "e2e-api-secret",
  GENIUSPAY_WEBHOOK_SECRET: "e2e-webhook-secret",
  GENIUSPAY_BASE_URL: "http://127.0.0.1:3199",
  GENIUSPAY_ENVIRONMENT: "sandbox",
};

const migration = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/migrate.ts"], {
  cwd: root,
  env,
  stdio: "inherit",
});
if (migration.status !== 0) process.exit(migration.status ?? 1);

const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextBin, "dev", "--hostname", "127.0.0.1", "--port", "3100"], {
  cwd: root,
  env,
  stdio: "inherit",
});

const stop = (signal) => {
  if (!server.killed) server.kill(signal);
};
process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
server.on("exit", (code) => process.exit(code ?? 0));
