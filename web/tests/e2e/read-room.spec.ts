import { expect, test } from "@playwright/test";

// Runs against the public-site server (project "landing"): /r/demo exists only there.
test("/r/demo shows the decision question and no internal ids", async ({ page }) => {
  const res = await page.goto("/r/demo");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 3 }).first()).toContainText("Which market do we launch in first");
  await expect(page.getByTestId("demo-banner")).toContainText("This is a demo room. Read-only.");
  await expect(page.getByRole("button", { name: "Copy link for your AI" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Self-host" })).toHaveAttribute("href", "/#start");
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\bD-\d+\b/);
  expect(text).not.toContain("itm_");
  expect(text).not.toContain("NOTICE");
  await expect(page.getByText("Text here was written by people and AIs in this room.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("/r/demo Markdown still carries the notice for AIs", async ({ request }) => {
  const res = await request.get("/r/demo?format=md");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("NOTICE");
});
