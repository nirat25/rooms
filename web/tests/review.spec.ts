import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { auditWorld, consentUrl, settle } from "./audit-world";
import { openChangeLook } from "./helpers";
import { limit } from "./limits";

// Review shots for the owner and the design critic: REVIEW_SHOTS=1 npx playwright test tests/review.spec.ts
// Writes full-viewport PNGs to test-results/review/. Skipped otherwise. Seeds one realistic team (seed-team.ts).

const OUT = "test-results/review";

test("review shots", async ({ browser }) => {
  test.skip(process.env.REVIEW_SHOTS !== "1", "set REVIEW_SHOTS=1 to write the review shots");
  test.setTimeout(limit(300_000));
  const w = await auditWorld(browser);
  test.skip(!w, "needs the SQLite e2e store");
  const { page, team, seeded } = w!;
  mkdirSync(OUT, { recursive: true });
  const main = `/t/${team}/r/${seeded.mainSlug}`;
  const leads = `/t/${team}/r/${seeded.leadsSlug}`;
  const shot = async (name: string, wait = 900) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${OUT}/${name}.png` });
  };
  const go = async (url: string, kind: "room" | "hall" | "plain") => {
    await page.goto(url);
    await settle(page, kind);
  };

  // ---------- 1440 ----------
  await page.setViewportSize({ width: 1440, height: 900 });
  await go(`/t/${team}`, "hall");
  await shot("01-hallway-1440");
  await openChangeLook(page);
  await expect(page.getByRole("dialog", { name: "Change icon and photo" })).toBeVisible();
  await shot("02-change-popover-1440");
  await page.keyboard.press("Escape");

  // 03: a decided decision (no band) with evidence on both sides; 04: the reopen band with one-sided evidence.
  await go(`${main}?view=decisions&d=D-1`, "room");
  await shot("03-decisions-index-and-document-1440");
  await go(`${main}?view=decisions&d=D-3`, "room");
  await expect(page.getByRole("group", { name: "Reopen request" })).toBeVisible();
  await shot("04-decision-detail-before-1440");
  await page.getByRole("button", { name: "Keep the decision" }).click();
  await expect(page.getByText("You kept the decision.")).toBeVisible();
  await shot("05-decision-detail-after-1440", 600);
  await page.getByRole("button", { name: "Undo" }).click(); // leaves the request open for the later shots

  await go(`${main}?view=tasks`, "room");
  await shot("06-tasks-1440");
  await go(`${main}?view=messages`, "room");
  await shot("07-messages-1440");
  await page.getByRole("searchbox", { name: "Search messages" }).fill("invoice");
  await expect(page.locator(".lg-search-count")).toContainText("found");
  await shot("08-messages-searching-1440", 700);

  await go(`${leads}?view=decisions`, "room");
  await shot("09-leads-decision-log-1440");
  await go(`/t/${team}/connect`, "plain");
  await page.locator('input[name="ai"][value="claude"]').check();
  await shot("10-connect-1440", 500);
  await page.goto(await consentUrl(page));
  await expect(page.getByRole("button", { name: "Allow" })).toBeVisible();
  await shot("11-oauth-consent-1440", 400);

  // ---------- 390 ----------
  await page.setViewportSize({ width: 390, height: 844 });
  await go(`/t/${team}`, "hall");
  await shot("12-hallway-390");
  await go(`${main}?view=decisions`, "room");
  await shot("13-decisions-390");
  await go(`${main}?view=messages`, "room");
  await shot("14-messages-390");
  await go(`${main}?view=tasks`, "room");
  await shot("15-tasks-390");
  await go(`${main}?view=decisions&d=D-3`, "room");
  await shot("16-decision-detail-390");

  // ---------- 1280 x 720 ----------
  await page.setViewportSize({ width: 1280, height: 720 });
  await go(`${main}?view=decisions`, "room");
  await shot("17-decisions-1280x720");
  await go(`${main}?view=tasks`, "room");
  await shot("18-tasks-1280x720");
  await page.setViewportSize({ width: 1440, height: 900 });
});
