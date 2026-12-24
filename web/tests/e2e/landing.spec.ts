import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { REPO_URL } from "../../src/lib/site";

// Runs against the server with ROOMS_PUBLIC_SITE=1 (see playwright.config.ts, project "landing").
// The "off" check at the end uses the main server, where the flag is unset.
const OFF_URL = `http://localhost:${Number(process.env.PLAYWRIGHT_PORT || "3100")}`;

// Routes other builders add. Until their work is merged on this branch they may be missing; once present they must resolve.
const src = join(process.cwd(), "src");
const NOT_MERGED_YET: Record<string, boolean> = {
  "/docs": !existsSync(join(src, "app", "docs")),
  "/docs/self-host": !existsSync(join(src, "app", "docs")),
  "/r/demo": !readdirSync(join(src, "server")).some((f) => f.startsWith("demo")),
};

const HEADLINE = ["Stop pasting between your team's AIs.", "One room where everyone works and decides."];

async function openLanding(page: Page, query = "") {
  await page.goto(`/${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(HEADLINE[0]);
}

test("landing renders the headline, title and the self-host command", async ({ page }) => {
  await openLanding(page);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toContainText(HEADLINE[1]);
  await expect(page).toHaveTitle("Rooms: one room for your team and its AIs");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Stop pasting between your team/);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  const cmd = page.locator("#cmd");
  await expect(cmd).toContainText(`git clone ${REPO_URL}`);
  await expect(cmd).toContainText("cd rooms && docker compose up");
  await expect(cmd).toContainText("http://localhost:3000");
});

test("the room address on the page is this site's own address", async ({ page, baseURL }) => {
  await openLanding(page);
  await expect(page.locator("#mcp")).toHaveText(`${baseURL}/api/mcp`);
  await expect(page.locator("#cc")).toHaveText(`claude mcp add --transport http rooms ${baseURL}/api/mcp`);
});

test("every link goes to a page that exists; GitHub links go to the repo", async ({ page, request, baseURL }) => {
  await openLanding(page);
  const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") as string));
  expect(hrefs.length).toBeGreaterThan(10);
  const internal = new Set<string>();
  for (const href of hrefs) {
    if (href.startsWith("#")) {
      const id = href.slice(1);
      if (id) expect(await page.locator(`[id="${id}"]`).count(), `anchor ${href}`).toBeGreaterThan(0);
    } else if (href.startsWith(REPO_URL)) {
      expect(href).toMatch(new RegExp(`^${REPO_URL}(/blob/main/(CONTRIBUTING\\.md|docs/roadmap\\.md)|/discussions)?$`));
    } else {
      expect(href.startsWith("/"), `unexpected external link ${href}`).toBe(true);
      internal.add(href);
    }
  }
  // The links the brief names are all there.
  for (const must of ["/docs", "/docs/self-host", "/r/demo", "/help", "/signin"]) expect(internal.has(must), must).toBe(true);
  for (const href of internal) {
    const res = await request.get(`${baseURL}${href}`, { maxRedirects: 5 });
    if (res.status() === 404 && NOT_MERGED_YET[href]) {
      test.info().annotations.push({ type: "pending", description: `${href} is added by another builder; not on this branch yet` });
      continue;
    }
    expect(res.status(), `${href} status`).toBeLessThan(400);
  }
});

test("Cloud waitlist: success, errors, and a hidden honeypot", async ({ page }) => {
  await openLanding(page);
  const bodies: unknown[] = [];
  let mode: "ok" | "limit" | "invalid" = "ok";
  await page.route("**/api/waitlist", async (route) => {
    bodies.push(route.request().postDataJSON());
    if (mode === "ok") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    if (mode === "limit") return route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "Too many tries. Try again later." }) });
    return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "Enter a valid email." }) });
  });
  const form = page.locator("#cloud-form");
  await form.scrollIntoViewIfNeeded();
  await expect(page.getByText("We email you once when Cloud opens.")).toBeVisible();

  // The honeypot is off screen, not focusable, and has autocomplete off.
  const hp = page.locator("#cloud-website");
  await expect(hp).toHaveAttribute("tabindex", "-1");
  await expect(hp).toHaveAttribute("autocomplete", "off");
  expect((await hp.boundingBox())!.x).toBeLessThan(-1000);

  // A bad address is stopped before any request.
  await page.locator("#cloud-email").fill("not-an-email");
  await form.getByRole("button", { name: "Tell me when" }).click();
  await expect(page.locator("#cloud-error")).toHaveText("Enter a valid email.");
  expect(bodies).toHaveLength(0);

  // Server limits show the server's short line.
  mode = "limit";
  await page.locator("#cloud-email").fill("maya@example.com");
  await form.getByRole("button", { name: "Tell me when" }).click();
  await expect(page.locator("#cloud-error")).toHaveText("Too many tries. Try again later.");
  expect(bodies).toEqual([{ email: "maya@example.com", website: "" }]);

  // Success replaces the form.
  mode = "ok";
  await form.getByRole("button", { name: "Tell me when" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Thanks. One email, when it's ready." })).toBeVisible();
  await expect(form).toHaveCount(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the page shows its end states, with no pinned scene", async ({ page }) => {
    await openLanding(page);
    await expect(page.locator(".la-a")).not.toHaveClass(/live/);
    expect(await page.evaluate(() => (window as unknown as { __scene?: unknown }).__scene)).toBeUndefined();
    // Every stop is on the page at once, in its finished state.
    await expect(page.locator("#dstate")).toHaveText("Decided");
    await expect(page.getByText("US first.", { exact: true }).first()).toBeVisible();
    for (const id of ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "pk"]) await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator("#roompage")).toBeVisible();
    await expect(page.locator("#claim-state")).toContainText("Theo · Codex is told.");
  });
});

test("?still shows the same end states with motion allowed", async ({ page }) => {
  await openLanding(page, "?still");
  await expect(page.locator(".la-a")).not.toHaveClass(/live/);
  await expect(page.locator("#dstate")).toHaveText("Decided");
});

test("with motion allowed the pinned scene runs and follows scroll", async ({ page }) => {
  await openLanding(page);
  await expect(page.locator(".la-a")).toHaveClass(/live/);
  await page.waitForFunction(() => !!(window as unknown as { __scene?: unknown }).__scene);
  const before = await page.evaluate(() => (window as unknown as { __scene: { p: number } }).__scene.p);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 3));
  await page.waitForFunction((b) => (window as unknown as { __scene: { p: number } }).__scene.p > b + 0.01, before);
});

test("the footer sends invited people to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Have an invite? Sign in" })).toHaveAttribute("href", "/signin");
});

test("Self-host button scrolls to the install section", async ({ page }) => {
  await openLanding(page);
  await page.getByRole("link", { name: "Self-host" }).first().click();
  await expect(page.locator("#start")).toBeInViewport();
});

test("sign-in and sign-up use the same world and keep their fields", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  await page.goto("/signup");
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  for (const l of ["Name", "Email", "Password"]) await expect(page.getByLabel(l)).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
});

test("with the public-site flag off, / shows sign-in", async ({ page }) => {
  await page.goto(`${OFF_URL}/`);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("#stage")).toHaveCount(0);
  await expect(page.locator("#cloud-form")).toHaveCount(0);
});
