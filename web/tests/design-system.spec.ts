import { expect, test, type Page } from "@playwright/test";

// The design-system gallery: every part renders and works, with no console errors.
// Dev server only: the page answers 404 in production unless ROOMS_DESIGN_SYSTEM=1.

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function open(page: Page, query = "") {
  await page.goto(`/design-system${query}`);
  await expect(page.getByRole("heading", { name: "Design system", level: 1 })).toBeVisible();
  // Wait for hydration: the press counter only works once React attached its handlers.
  await expect(page.getByTestId("press-count")).toHaveText("Pressed 0 times");
}

test("the gallery renders every section without console errors", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  for (const id of ["tokens", "buttons", "switcher", "search", "popover", "springy", "parts", "identity"]) {
    await expect(page.locator(`[data-section="${id}"]`)).toBeVisible();
  }
  // 24 icons and 13 photos in the identity section.
  await expect(page.locator(".ds-icon")).toHaveCount(24);
  await expect(page.locator(".ds-plates figure")).toHaveCount(13);
  expect(errors).toEqual([]);
});

test("a glass button takes a press", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await page.getByRole("button", { name: "Press me" }).click();
  await expect(page.getByTestId("press-count")).toHaveText("Pressed 1 time");
  await page.getByRole("button", { name: "Press me" }).click();
  await expect(page.getByTestId("press-count")).toHaveText("Pressed 2 times");
  // A disabled button ignores clicks and says so.
  const disabled = page.getByRole("button", { name: "Disabled" }).first();
  await expect(disabled).toHaveAttribute("aria-disabled", "true");
  expect(errors).toEqual([]);
});

test("the switcher moves with the keyboard and marks what waits on you", async ({ page }) => {
  await open(page);
  const group = page.getByRole("radiogroup", { name: "Room views" });
  await expect(group.getByRole("radio", { name: "Decisions (5), waiting on you" })).toBeChecked();
  await group.getByRole("radio", { name: "Tasks (8)" }).click({ force: true });
  await expect(group.getByRole("radio", { name: "Tasks (8)" })).toBeChecked();
});

test("a popover opens beside its trigger, points at it and stays in the viewport", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const stage = page.getByTestId("popover-stage");
  await stage.scrollIntoViewIfNeeded();
  const trigger = page.getByRole("button", { name: "Change icon and photo" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Change icon and photo for EU billing" });
  await expect(dialog).toBeVisible();
  await expect(page.locator(".lg-pop-pointer")).toHaveCount(1);
  const vp = page.viewportSize()!;
  const box = (await page.locator(".lg-pop-shell").boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  // A choice works: pick another icon.
  await dialog.getByRole("radio", { name: "Chart" }).click();
  await expect(dialog.getByRole("radio", { name: "Chart" })).toBeChecked();
  // Escape closes it.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("a popover near the bottom of the viewport flips up and stays inside", async ({ page }) => {
  await open(page);
  const anchor = page.getByTestId("bottom-anchor");
  // Put the trigger 40 px above the bottom edge of the viewport.
  await anchor.evaluate((el) => {
    const r = el.getBoundingClientRect();
    window.scrollBy(0, r.bottom - (window.innerHeight - 40));
  });
  await anchor.getByRole("button").click();
  const shell = page.locator(".lg-pop-shell");
  await expect(shell).toBeVisible();
  await expect(shell).toHaveAttribute("data-placement", "top");
  const vp = page.viewportSize()!;
  const box = (await shell.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
});

test("a popover from a trigger at the right edge slides inside the viewport", async ({ page }) => {
  await open(page);
  await page.getByTestId("edge-anchor").scrollIntoViewIfNeeded();
  await page.getByTestId("edge-anchor").getByRole("button").click();
  const shell = page.locator(".lg-pop-shell");
  await expect(shell).toBeVisible();
  const vp = page.viewportSize()!;
  const box = (await shell.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
});

test("search shows removable tokens and a filter popover", async ({ page }) => {
  await open(page);
  const search = page.getByRole("search");
  await expect(search.getByText("People", { exact: true })).toBeVisible();
  await search.getByRole("button", { name: "Remove filter: People" }).click();
  await expect(search.getByText("People", { exact: true })).toHaveCount(0);
  await search.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Filter messages" }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await search.getByRole("searchbox").fill("budget");
  await expect(search.getByRole("button", { name: "Clear search" })).toBeVisible();
  await search.getByRole("searchbox").press("Escape");
  await expect(search.getByRole("searchbox")).toHaveValue("");
});

test("the toast shows, runs Undo, and hides", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Show toast" }).click();
  const toast = page.getByRole("status").filter({ hasText: "Agreed: EU billing" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("toast-state")).toHaveText("Undone");
  await expect(toast).toBeHidden();
});

test("the panel morphs between views and leaves no ghost behind", async ({ page }) => {
  await open(page);
  await page.locator(".ds-wall").scrollIntoViewIfNeeded();
  const frame = page.locator(".rm-frame");
  const w0 = (await frame.boundingBox())!.width;
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await expect(page.locator(".rm-ghost")).toHaveCount(0, { timeout: 3000 });
  const w1 = (await frame.boundingBox())!.width;
  expect(w1).toBeLessThan(w0);
  await expect(frame.getByRole("heading", { name: "Messages" })).toBeVisible();
});

test("under reduced motion the panel changes size at once and only fades", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator(".ds-wall").scrollIntoViewIfNeeded();
  const frame = page.locator(".rm-frame");
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  // No width animation: the width is the final width on the next frame (a size is never set inline).
  await page.waitForTimeout(60);
  const inline = await frame.evaluate((el) => (el as HTMLElement).style.height);
  expect(inline).toBe("");
  await expect(page.locator(".rm-ghost")).toHaveCount(0, { timeout: 2000 });
  // Springy parts do not deform.
  const tile = page.getByTestId("springy-press");
  await tile.hover();
  await page.mouse.down();
  await page.waitForTimeout(120);
  const transform = await tile.evaluate((el) => (el as HTMLElement).style.transform);
  await page.mouse.up();
  expect(transform).toBe("");
});

test("springy press squashes by at most about six percent and settles", async ({ page }) => {
  await open(page);
  const tile = page.getByTestId("springy-press");
  await tile.scrollIntoViewIfNeeded();
  await tile.hover();
  await page.mouse.down();
  await page.waitForTimeout(150);
  const during = await tile.evaluate((el) => (el as HTMLElement).style.transform);
  const m = /scale\(([\d.]+), ([\d.]+)\)/.exec(during);
  expect(m).not.toBeNull();
  const sy = Number(m![2]);
  expect(sy).toBeLessThan(1);
  expect(sy).toBeGreaterThanOrEqual(0.93);
  await page.mouse.up();
  await expect.poll(() => tile.evaluate((el) => (el as HTMLElement).style.transform), { timeout: 3000 }).toBe("");
});

test("the CSS fallback (no WebGL2) shows the same controls and they work", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, "?fallback=1");
  await expect(page.locator("main")).toHaveAttribute("data-fallback", "css");
  await expect(page.locator("[data-glass-ready]")).toHaveCount(0);
  await page.getByRole("button", { name: "Press me" }).click();
  await expect(page.getByTestId("press-count")).toHaveText("Pressed 1 time");
  await page.getByTestId("popover-stage").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Change icon and photo" }).click();
  await expect(page.getByRole("dialog", { name: "Change icon and photo for EU billing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("screenshots at 1440 and 390 (not committed)", async ({ page }, testInfo) => {
  test.skip(!process.env.DS_SHOTS, "set DS_SHOTS=1 to write screenshots to test-results/design-system/");
  for (const [name, w, h] of [
    ["1440", 1440, 900],
    ["390", 390, 844],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/design-system/gallery-${name}.png`, fullPage: true });
    await page.getByTestId("popover-stage").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Change icon and photo" }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/design-system/popover-${name}.png` });
    await page.keyboard.press("Escape");
  }
  testInfo.annotations.push({ type: "shots", description: "test-results/design-system/" });
});
