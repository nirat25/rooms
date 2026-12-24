import { expect, test, type Browser, type Page } from "@playwright/test";
import { addTeammate, PASSWORD, createRoom, createTeam, openTeamMenu, openTeamSettings, signUp, uid } from "./helpers";
import { limit } from "./limits";

// The test server sets ROOMS_ADMIN_EMAILS to this address (playwright.config.ts).
const SITE_ADMIN = "site-admin@example.com";
const NEW_PASSWORD = "another-horse-battery";

const newPage = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage();

async function account(browser: Browser, name: string, email: string): Promise<Page> {
  const page = await newPage(browser);
  await signUp(page, name, email);
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  return page;
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("an owner removes a teammate, who then loses the team", async ({ browser }) => {
  test.slow();
  const id = uid();
  const owner = await account(browser, "Olive Owner", `olive-${id}@example.com`);
  const team = await createTeam(owner, `Leavers ${id}`);
  await createRoom(owner, "Plans");
  const roomPath = new URL(owner.url()).pathname;
  const mateEmail = `mo-${id}@example.com`;
  const mate = await account(browser, "Mo Mate", mateEmail);

  await owner.goto(`/t/${team}`);
  const menu = await openTeamMenu(owner);
  await addTeammate(menu, mateEmail, mate);
  await expect(menu.getByRole("button", { name: "Options for Olive Owner" })).toHaveCount(0); // nothing to do to yourself
  await menu.getByRole("button", { name: "Options for Mo Mate" }).click();
  await expect(menu.getByRole("button", { name: /Reset password/ })).toHaveCount(0); // not a site admin
  await expect(menu.getByRole("button", { name: "Leave team" })).toHaveCount(0);
  const settings = await openTeamSettings(owner);
  await expect(settings.getByRole("button", { name: "Change password" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Leave team" })).toHaveCount(0); // the last owner
  await owner.goto(`/t/${team}`);
  await openTeamMenu(owner);
  await menu.getByRole("button", { name: "Options for Mo Mate" }).click();

  await mate.goto(`/t/${team}`);
  await expect(mate.locator(".hw-root[data-ready]")).toBeVisible();

  await menu.getByRole("button", { name: "Remove Mo Mate from team" }).click();
  await expect(menu).toContainText(`Remove Mo Mate from Leavers ${id}?`);
  await menu.getByRole("button", { name: "Yes, remove Mo Mate" }).click();
  await expect(menu.getByText(mateEmail, { exact: true })).toHaveCount(0);

  for (const path of [`/t/${team}`, roomPath]) {
    await mate.goto(path);
    await expect(mate.locator(".hw-root, .rs-root")).toHaveCount(0);
    await expect(mate.getByText(/not found|could not be found|isn.t here/i).first()).toBeVisible();
  }
});

test("a site admin's reset link works once; a person changes their own password and leaves", async ({ browser }) => {
  test.setTimeout(limit(120_000));
  const id = uid();
  const admin = await newPage(browser);
  await signUp(admin, "Site Admin", SITE_ADMIN);
  // Another spec may already have made this account.
  const fresh = admin.getByRole("heading", { name: "Create your team" });
  const taken = admin.locator("main [role=alert]");
  await expect(fresh.or(taken)).toBeVisible();
  if (await taken.isVisible()) {
    await signIn(admin, SITE_ADMIN, PASSWORD);
    await expect(admin).toHaveURL(/\/t\//);
    await admin.goto("/");
  }
  const mateEmail = `rae-${id}@example.com`;
  const rae = await account(browser, "Rae Reset", mateEmail);
  const team = (await fresh.isVisible()) ? await createTeam(admin, `Resets ${id}`) : new URL(admin.url()).pathname.split("/")[2];

  const menu = await openTeamMenu(admin);
  await addTeammate(menu, mateEmail, rae);
  await menu.getByRole("button", { name: "Options for Rae Reset" }).click();
  await menu.getByRole("button", { name: "Reset password for Rae Reset" }).click();
  const link = (await menu.getByTestId("reset-link").textContent())!.trim();
  expect(link).toContain("/reset?token=");

  const visitor = await newPage(browser);
  await visitor.goto(link);
  await visitor.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await visitor.getByLabel("New password again").fill(`${NEW_PASSWORD}x`);
  await visitor.getByRole("button", { name: "Set new password" }).click();
  await expect(visitor.locator("main [role=alert]")).toContainText("not the same");
  await visitor.getByLabel("New password again").fill(NEW_PASSWORD);
  await visitor.getByRole("button", { name: "Set new password" }).click();
  await expect(visitor.locator("main [role=status]")).toContainText("Your password is changed.");

  await visitor.goto(link);
  await expect(visitor.getByText("This reset link is not valid or has expired.")).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Set new password" })).toHaveCount(0);

  await signIn(visitor, mateEmail, NEW_PASSWORD);
  await expect(visitor).toHaveURL(/\/t\//);
  await visitor.goto(`/t/${team}`);
  const own = await openTeamSettings(visitor);
  await own.getByRole("button", { name: "Change password" }).click();
  await own.getByLabel("Current password").fill(PASSWORD); // the old one
  await own.getByLabel("New password").fill(PASSWORD);
  await own.getByRole("button", { name: "Save new password" }).click();
  await expect(own.getByRole("alert")).toContainText("current password is not correct");
  await own.getByLabel("Current password").fill(NEW_PASSWORD);
  await own.getByLabel("New password").fill(PASSWORD);
  await own.getByRole("button", { name: "Save new password" }).click();
  await expect(visitor.getByText("Password changed. Sign in again.")).toBeVisible();

  await signIn(visitor, mateEmail, PASSWORD);
  await expect(visitor).toHaveURL(/\/t\//);
  await visitor.goto(`/t/${team}`);
  const again = await openTeamSettings(visitor);
  await again.getByRole("button", { name: "Leave team" }).click();
  await again.getByRole("button", { name: `Yes, leave` }).click();
  await expect(visitor).not.toHaveURL(new RegExp(`/t/${team}`));
});
