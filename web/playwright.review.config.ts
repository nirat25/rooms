import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Review shots against a production build, so the dev badge never shows:
//   REVIEW_SHOTS=1 npx playwright test -c playwright.review.config.ts
// Builds into .next-review, then runs `next start`. The server believes it lives at rooms.example.com (NEXTAUTH_URL), so the
// Connect page shows a realistic address; the browser still talks to localhost. REVIEW_NEXTAUTH_URL overrides it.
const PORT = Number(process.env.REVIEW_PORT || "3120");
const BASE_URL = `http://localhost:${PORT}`;
const E2E_DIR = (process.env.ROOMS_E2E_DIR ||= mkdtempSync(join(tmpdir(), "rooms-review-")));
const ENV = {
  NEXTAUTH_SECRET: "playwright-test-secret-not-for-production",
  NEXTAUTH_URL: process.env.REVIEW_NEXTAUTH_URL || "https://rooms.example.com",
  ROOMS_ALLOWED_EMAILS: "",
  MOCK_AI: "1",
  DATABASE_URL: "",
  ROOMS_SQLITE_PATH: join(E2E_DIR, "main.db"),
  NEXT_DIST_DIR: ".next-review",
};

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/review.spec.ts",
  timeout: 300000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {},
  },
  projects: [{ name: "review", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npx next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 400000,
    env: ENV,
  },
});
