import { expect, test } from "@playwright/test";

// Without ROOMS_PUBLIC_SITE=1 (a team's own instance), a signed-out visitor to "/" gets the sign-in page.
// The landing page itself is covered by tests/e2e/landing.spec.ts.
test("home page shows sign-in to a signed-out visitor", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
});
