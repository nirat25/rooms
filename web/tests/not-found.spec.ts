import { expect, test } from "@playwright/test";

test("an unknown address shows the not-found page with the way back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found", level: 1 })).toBeVisible();
  // The plain app header is hidden here; the page carries its own title pill.
  await expect(page.locator("body > header")).toBeHidden();
  await page.getByRole("link", { name: "Go to your rooms" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("sign-in has no Self-host button, only the quiet footer link", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByText("Sign in to your team.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Self-host" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Host your own" })).toHaveAttribute("href", "/docs/self-host");
});

test("the health check answers", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  expect(await res.json()).toEqual({ ok: true, db: true });
});
