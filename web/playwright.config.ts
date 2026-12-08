import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT || "3100");
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 45000,
  retries: 0,
  // One worker: later specs share one dev server and one store. Keep this
  // until the store is isolated per worker.
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    screenshot: "only-on-failure",
    video: process.env.CHROMIUM_EXECUTABLE_PATH ? "off" : "retain-on-failure",
    // Optional override for environments where Playwright's managed browsers
    // cannot be downloaded. Unset locally: the default browser is used.
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH
      ? {
          executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
          args: (process.env.CHROMIUM_EXTRA_ARGS || "").split(" ").filter(Boolean),
        }
      : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: BASE_URL,
    // Never attach to a developer's running server: it may use other config.
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 60000,
    env: {
      NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || "playwright-secret",
      MOCK_AI: "1",
    },
  },
});
