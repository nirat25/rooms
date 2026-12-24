import { expect, type Locator, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-battery";

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function signUp(page: Page, name: string, email: string, password = PASSWORD) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Creates a team and lands in its hallway. Returns the team slug. */
export async function createTeam(page: Page, name: string): Promise<string> {
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await page.getByLabel("Team name").fill(name);
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.locator(".hw-root[data-ready]")).toBeVisible();
  return new URL(page.url()).pathname.split("/")[2];
}

/** From the hallway: New room, then the form. Lands inside the new room. */
export async function createRoom(page: Page, name: string, opts: { peopleOnly?: boolean } = {}): Promise<void> {
  await expect(page.locator(".hw-root[data-ready]")).toBeVisible();
  await page.getByRole("button", { name: "New room" }).click();
  const dialog = page.getByRole("dialog", { name: "New room" });
  await dialog.getByLabel("Room name").fill(name);
  if (opts.peopleOnly) await dialog.getByLabel("People only (no AI)").check();
  await dialog.getByRole("button", { name: "Create room" }).click();
  await expect(page).toHaveURL(/\/r\/[^/]+/);
}

/**
 * `page.goto`, tried once more when the navigation is aborted. The dev server reloads an open page
 * when it compiles a new route, and that reload can cancel a navigation that starts at the same moment.
 */
export async function go(page: Page, path: string) {
  try {
    await page.goto(path);
  } catch (e) {
    if (!String(e).includes("ERR_ABORTED")) throw e;
    await page.goto(path);
  }
}

export async function openPeople(page: Page) {
  await expect(page.locator(".rs-root[data-ready]")).toBeVisible();
  await page.getByRole("button", { name: /Show who is in this room/ }).click();
  const dialog = page.getByRole("dialog", { name: "People in this room" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** The Team settings page of the team in view (the address is under /t/<team>). */
export async function openTeamSettings(page: Page) {
  const team = new URL(page.url()).pathname.split("/")[2]!;
  await page.goto(`/t/${team}/settings`);
  await page.locator(".st-root[data-ready]").waitFor();
  return page.locator(".st-sheet");
}

export async function openTeamMenu(page: Page) {
  await expect(page.locator(".hw-root[data-ready]")).toBeVisible();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Team" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** On the hallway's front card: the "..." menu, then "Change icon or photo". Opens the Change popover. */
export async function openChangeLook(page: Page) {
  await page.getByRole("button", { name: /^More for/ }).click();
  await page.getByRole("menuitem", { name: "Change icon or photo" }).click();
}

/**
 * In the open team menu: the owner makes an invite link for `email`, and `member` (signed in as that
 * email) opens it and presses Join. Typing an email alone never adds an account to a team.
 */
export async function addTeammate(menu: Locator, email: string, member: Page): Promise<void> {
  await menu.getByLabel(/Email/).fill(email);
  await menu.getByRole("button", { name: "Add to team" }).click();
  await expect(menu.getByText(`Link made for ${email}. Send it to them.`)).toBeVisible();
  const link = (await menu.getByTestId("invite-link").textContent()) ?? "";
  await member.goto(link);
  await member.getByRole("button", { name: /^Join / }).click();
  await expect(member).toHaveURL(/\/t\/[^/]+$/);
  // The owner's open menu was drawn before the join: draw it again so the new member is listed.
  const owner = menu.page();
  await owner.reload();
  await openTeamMenu(owner);
}
