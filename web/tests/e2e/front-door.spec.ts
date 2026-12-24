import { expect, test, type Page } from "@playwright/test";
import { createTeam, signUp, uid } from "../helpers";

// The small moments of the front door and the plain pages. SHOTS=1 also saves screenshots.
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3000);

async function shot(page: Page, name: string) {
  if (!process.env.SHOTS) return;
  for (const [w, h, tag] of [[1440, 900, "wide"], [390, 844, "narrow"]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: `test-results/polish-d/${name}-${tag}.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

test("sign in: the password can be shown, waiting is at once, the error sits on the field", async ({ page }) => {
  await page.goto("/signin");
  const button = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(button).toBeEnabled();
  await shot(page, "signin");
  const email = page.getByLabel("Email");
  const password = page.getByLabel("Password", { exact: true });
  await email.fill("maya.okonkwo@example.com");
  await password.fill("not-the-password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");

  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/auth/callback/credentials**", async (route) => {
    await held;
    await route.continue();
  });
  await button.click();
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await page.waitForTimeout(600);
  await shot(page, "signin-waiting");
  release();
  await expect(page.getByText("Email or password is not correct.")).toBeVisible();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveValue("maya.okonkwo@example.com");
  await shot(page, "signin-error");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`help card under the pointer (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/help");
    await shot(page, "help");
    const card = page.locator("figure").first();
    await card.hover();
    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).transform)).toBe(reducedMotion === "reduce" ? "none" : "matrix(1, 0, 0, 1, 0, -2)");
  });
}

test("screenshots of the other screens", async ({ page, request }) => {
  test.skip(!process.env.SHOTS, "only for review");
  for (const [name, path] of [["signup", "/signup"], ["reset-invalid", "/reset?token=x"], ["invite-signed-out", "/invite?token=x"], ["not-found", "/nothing-here"]] as const) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await shot(page, name);
  }
  await page.goto(`http://localhost:${PORT + 3}/pricing`);
  await shot(page, "pricing");
  await page.goto(`http://localhost:${PORT + 2}/r/demo`);
  await shot(page, "read-room");
  await page.emulateMedia({ media: "print" });
  await page.screenshot({ path: "test-results/polish-d/read-room-print.png" });
  await page.emulateMedia({ media: "screen" });

  const id = uid();
  await signUp(page, "Maya Okonkwo-Lindqvist", `maya.${id}@example.com`);
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await shot(page, "new-team");
  const client = await (await request.post("/oauth/register", { data: { client_name: "Claude Code", redirect_uris: ["http://localhost:9999/cb"] } })).json();
  const authorize = `/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: "http://localhost:9999/cb", code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256" })}`;
  await createTeam(page, `Northwind ${id}`);
  await page.goto(authorize);
  await shot(page, "consent");
  await page.context().clearCookies();
  await page.goto(authorize);
  await shot(page, "consent-signed-out");
});
