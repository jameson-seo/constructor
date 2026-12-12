// Browser tests: they start the built server on its own port and drive the real page.
// usage: bash server/build.sh && npx playwright install chromium && npx playwright test
// (set PW_CHANNEL=msedge or chrome to use a browser that is already installed)
import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";

const exe = ["constructorr-server.exe", "constructorr-server"].map((f) => path.resolve("build/server", f)).find(existsSync) ?? path.resolve("build/server/constructorr-server");
// STATIC=1 runs the same tests against a plain file server, so the game must run as WebAssembly in the browser
const STATIC = Boolean(process.env.STATIC);
const PORT = STATIC ? 9302 : 9301;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  workers: 1, // one server, one game at a time
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: process.env.PW_CHANNEL || undefined, viewport: { width: 1440, height: 800 }, trace: "retain-on-failure" },
  webServer: { command: STATIC ? `node tools/static-server.mjs ${PORT}` : `"${exe}" --web web --port ${PORT}`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: !process.env.CI, timeout: 30_000 },
});
