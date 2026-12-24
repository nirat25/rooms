import { expect, test } from "@playwright/test";

// The e2e servers run without ROOMS_PLANS, like the owner's own instance.
// Keep in step with playwright.config.ts: the third server has the public site on.
const PUBLIC_URL = `http://localhost:${Number(process.env.PLAYWRIGHT_PORT || "3100") + 2}`;

test.describe("plans are off by default", () => {
  test("/pricing is a 404", async ({ page }) => {
    const res = await page.goto("/pricing");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("You pay for people, not AIs.")).toHaveCount(0);
  });

  test("the landing footer has no Pricing link", async ({ page }) => {
    await page.goto(`${PUBLIC_URL}/?still`);
    const footer = page.getByRole("navigation", { name: "Footer" });
    await expect(footer.getByRole("link", { name: "Help videos" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Pricing" })).toHaveCount(0);
  });
});
