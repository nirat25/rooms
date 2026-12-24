import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";
import { limit } from "./tests/limits";

const PORT = Number(process.env.PLAYWRIGHT_PORT || "3100");
const BASE_URL = `http://localhost:${PORT}`;
const GATED_PORT = PORT + 1;
const GATED_URL = `http://localhost:${GATED_PORT}`;
// A third server with the public site on (landing page at "/"). Used by tests/e2e/landing.spec.ts.
const PUBLIC_PORT = PORT + 2;
const PUBLIC_URL = `http://localhost:${PUBLIC_PORT}`;
// A fourth server with plans on, as on a hosted instance. Used by tests/plan-limits.spec.ts.
const PLANS_PORT = PORT + 3;
const PLANS_URL = `http://localhost:${PLANS_PORT}`;
// Keep in step with tests/gated.spec.ts.
const GATED_ALLOWED = "allowed-person@example.com, Second-Allowed@example.com";

// Keep in step with tests/people.spec.ts and tests/plan-limits.spec.ts.
const SITE_ADMIN = "site-admin@example.com";

// Fixed test values: CI needs no secrets, and a developer's env cannot leak in.
const TEST_SECRET = "playwright-test-secret-not-for-production";

// A fresh SQLite file per run, so the suite exercises a real adapter. Workers re-read this
// file and must see the same folder, so the main process records it in the environment.
const E2E_DIR = (process.env.ROOMS_E2E_DIR ||= mkdtempSync(join(tmpdir(), "rooms-e2e-")));

/**
 * `PLAYWRIGHT_SERVERS=main` (or `main,plans`) starts only those servers and runs only their projects,
 * for a quick run of a few specs. Names: main, landing, gated, plans. Unset: everything.
 */
const ONLY = (process.env.PLAYWRIGHT_SERVERS || "").split(",").map((n) => n.trim()).filter(Boolean);
const wanted = (name: string) => ONLY.length === 0 || ONLY.includes(name);

type Server = Extract<PlaywrightTestConfig["webServer"], { command: string }>;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/warm-up.ts",
  timeout: limit(60_000),
  // The dev server compiles each route on first use; on a slow runner that takes longer than the 5 s default.
  expect: { timeout: limit(15_000) },
  retries: 0,
  // One worker: later specs share one dev server and one store. Keep this
  // until the store is isolated per worker.
  workers: 1,
  reporter: [["list"]],
  use: {
    // A step that waits for something that never comes fails here, not at the end of a long journey.
    actionTimeout: limit(30_000),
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
  projects: [
    { name: "chromium", testIgnore: ["**/gated.spec.ts", "**/landing.spec.ts", "**/read-room.spec.ts", "**/plan-limits.spec.ts"], use: { ...devices["Desktop Chrome"] } },
    {
      name: "landing",
      testMatch: ["**/landing.spec.ts", "**/read-room.spec.ts"],
      use: { ...devices["Desktop Chrome"], baseURL: PUBLIC_URL },
    },
    {
      name: "gated",
      testMatch: "**/gated.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: GATED_URL },
    },
    {
      name: "plans",
      testMatch: "**/plan-limits.spec.ts",
      // One test, so every page it opens is compiled for the first time.
      expect: { timeout: limit(60_000) },
      use: { ...devices["Desktop Chrome"], baseURL: PLANS_URL },
    },
  ].filter((p) => wanted(p.name === "chromium" ? "main" : p.name)),
  webServer: (<Server[]>[
    {
      command: `npm run dev -- --port ${PORT}`,
      url: BASE_URL,
      // Never attach to a developer's running server: it may use other config.
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 60000,
      env: {
        NEXTAUTH_SECRET: TEST_SECRET,
        ROOMS_KEEP_ROUTES: "1",
        NEXTAUTH_URL: BASE_URL,
        ROOMS_ALLOWED_EMAILS: "",
        ROOMS_ADMIN_EMAILS: SITE_ADMIN,
        ROOMS_PUBLIC_SITE: "",
        MOCK_AI: "1",
        // Off: the suite signs up many accounts from one address.
        ROOMS_RATE_LIMITS: "off",
        // Never a real database: DATABASE_URL is blanked, SQLite is a temp file. To run the suite on
        // a throwaway Postgres, set ROOMS_E2E_DATABASE_URL (never DATABASE_URL).
        DATABASE_URL: process.env.ROOMS_E2E_DATABASE_URL ?? "",
        ROOMS_SQLITE_PATH: join(E2E_DIR, "main.db"),
      },
    },
    {
      // Second server with the sign-up gate on, in its own build folder.
      command: `npm run dev -- --port ${GATED_PORT}`,
      url: GATED_URL,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 60000,
      env: {
        NEXTAUTH_SECRET: TEST_SECRET,
        ROOMS_KEEP_ROUTES: "1",
        NEXTAUTH_URL: GATED_URL,
        ROOMS_ALLOWED_EMAILS: GATED_ALLOWED,
        ROOMS_ADMIN_EMAILS: "",
        NEXT_DIST_DIR: ".next-gated",
        ROOMS_PUBLIC_SITE: "",
        MOCK_AI: "1",
        // Off: the suite signs up many accounts from one address.
        ROOMS_RATE_LIMITS: "off",
        DATABASE_URL: "",
        ROOMS_SQLITE_PATH: join(E2E_DIR, "gated.db"),
      },
    },
    {
      // Third server with the public site on, in its own build folder.
      command: `npm run dev -- --port ${PUBLIC_PORT}`,
      url: PUBLIC_URL,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 60000,
      env: {
        NEXTAUTH_SECRET: TEST_SECRET,
        ROOMS_KEEP_ROUTES: "1",
        NEXTAUTH_URL: PUBLIC_URL,
        ROOMS_ALLOWED_EMAILS: "",
        ROOMS_PUBLIC_SITE: "1",
        ROOMS_ADMIN_EMAILS: "",
        NEXT_DIST_DIR: ".next-public",
        MOCK_AI: "1",
        // Off: the suite signs up many accounts from one address.
        ROOMS_RATE_LIMITS: "off",
        DATABASE_URL: "",
        ROOMS_SQLITE_PATH: join(E2E_DIR, "public.db"),
      },
    },
    {
      command: `npm run dev -- --port ${PLANS_PORT}`,
      url: PLANS_URL,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 60000,
      env: {
        NEXTAUTH_SECRET: TEST_SECRET,
        ROOMS_KEEP_ROUTES: "1",
        NEXTAUTH_URL: PLANS_URL,
        ROOMS_ALLOWED_EMAILS: "",
        ROOMS_ADMIN_EMAILS: SITE_ADMIN,
        ROOMS_PUBLIC_SITE: "",
        ROOMS_PLANS: "1",
        NEXT_DIST_DIR: ".next-plans",
        MOCK_AI: "1",
        DATABASE_URL: "",
        ROOMS_SQLITE_PATH: join(E2E_DIR, "plans.db"),
      },
    },
  ]).filter((_, i) => wanted(["main", "gated", "landing", "plans"][i])),
});
