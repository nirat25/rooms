import { expect, test } from "@playwright/test";
import { createRoom, createTeam, openTeamSettings, signUp, uid } from "./helpers";
import { limit } from "./limits";

// Runs on the server with plans on (see playwright.config.ts). Keep the admin address in step with it.
const SITE_ADMIN = "site-admin@example.com";

test("a Free team stops at three rooms; a site admin moves it to Team and the room is made", async ({ page }) => {
  test.setTimeout(limit(420_000));
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = uid();
  await signUp(page, "Site Admin", SITE_ADMIN);
  const team = await createTeam(page, `Plans ${id}`);
  for (const name of ["One", "Two", "Three"]) {
    await createRoom(page, name);
    await page.goto(`/t/${team}`);
  }

  const newRoom = page.getByRole("dialog", { name: "New room" });
  const tryFourth = async () => {
    await expect(page.locator(".hw-root[data-ready]")).toBeVisible();
    await page.getByRole("button", { name: "New room" }).click();
    await newRoom.getByLabel("Room name").fill("Four");
    await newRoom.getByRole("button", { name: "Create room" }).click();
  };
  await tryFourth();
  await expect(newRoom.getByRole("alert")).toHaveText("The Free plan holds 3 rooms. Move to the Team plan to add more.");

  await page.goto(`/t/${team}`);
  const menu = await openTeamSettings(page);
  const plan = menu.getByRole("region", { name: "Plan" });
  await expect(plan).toContainText("Free plan · 1 of 5 people · 3 of 3 rooms");
  await expect(plan.getByRole("link", { name: "See plans" })).toHaveAttribute("href", "/pricing");

  await plan.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/plan/settings-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await plan.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/plan/settings-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();

  await plan.getByRole("button", { name: "Team", exact: true }).click();
  await expect(plan).toContainText("Team plan · 1 of 50 people · 3 rooms");

  await page.goto(`/t/${team}`);
  await tryFourth();
  await expect(page).toHaveURL(/\/r\/four$/);
});
