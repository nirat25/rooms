import { expect, test, type Browser, type Page } from "@playwright/test";
import { addTeammate, PASSWORD, createRoom, createTeam, openTeamMenu, openTeamSettings, signUp, uid } from "./helpers";

const NEW_PASSWORD = "another-horse-battery";

const newPage = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage();

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a password change signs out every browser", async ({ browser }) => {
  test.slow();
  const id = uid();
  const email = `pia-${id}@example.com`;
  const old = await newPage(browser);
  await signUp(old, "Pia Password", email);
  const team = await createTeam(old, `Keys ${id}`);

  const here = await newPage(browser);
  await signIn(here, email, PASSWORD);
  await expect(here.locator(".hw-root[data-ready]")).toBeVisible();
  const menu = await openTeamSettings(here);
  await menu.getByRole("button", { name: "Change password" }).click();
  await menu.getByLabel("Current password").fill(PASSWORD);
  await menu.getByLabel("New password").fill(NEW_PASSWORD);
  await menu.getByRole("button", { name: "Save new password" }).click();
  await expect(here).toHaveURL(/\/signin/);
  await expect(here.getByText("Password changed. Sign in again.")).toBeVisible();

  await old.goto(`/t/${team}`);
  await expect(old).toHaveURL(/\/signin/);

  await signIn(here, email, NEW_PASSWORD);
  await expect(here).toHaveURL(new RegExp(`/t/${team}`));
});

test("a deleted account cannot sign in, and its work stays without the name", async ({ browser }) => {
  test.slow();
  const id = uid();
  const owner = await newPage(browser);
  await signUp(owner, "Ora Owner", `ora-${id}@example.com`);
  const team = await createTeam(owner, `Stays ${id}`);
  await createRoom(owner, "Plans");
  const tasksPath = `${new URL(owner.url()).pathname}?view=tasks`;

  const email = `dee-${id}@example.com`;
  const dee = await newPage(browser);
  await signUp(dee, "Dee Departing", email);
  await expect(dee.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await owner.goto(`/t/${team}`);
  const menu = await openTeamMenu(owner);
  await menu.getByRole("checkbox", { name: "Plans" }).check();
  await addTeammate(menu, email, dee);

  await dee.goto(tasksPath);
  await expect(dee.locator(".rs-root[data-ready]")).toBeVisible();
  await dee.getByRole("button", { name: "New task" }).first().click();
  const form = dee.getByRole("form", { name: "New task" });
  await form.getByLabel("Title").fill("Order the badges");
  await form.getByRole("button", { name: "Add task" }).click();
  const row = dee.locator(".tk-row", { hasText: "Order the badges" });
  await row.getByRole("button", { name: "Claim" }).click();
  await expect(row.locator(".tk-meta")).toContainText("Dee");

  await dee.goto(`/t/${team}`);
  const own = await openTeamSettings(dee);
  await own.getByRole("button", { name: "Delete account" }).click();
  await own.getByLabel("Your email").fill("someone-else@example.com");
  await own.getByLabel("Password to confirm").fill(PASSWORD);
  await own.getByRole("button", { name: "Delete my account" }).click();
  await expect(own.getByRole("alert")).toContainText("Type your account email");
  await own.getByLabel("Your email").fill(email);
  await own.getByRole("button", { name: "Delete my account" }).click();
  await expect(dee).toHaveURL(/localhost:\d+\/$/);

  await signIn(dee, email, PASSWORD);
  await expect(dee.getByText("Email or password is not correct.")).toBeVisible();

  await owner.goto(tasksPath);
  const kept = owner.locator(".tk-row", { hasText: "Order the badges" });
  await expect(kept.locator(".tk-meta")).toContainText("Deleted account");
  await expect(owner.locator("body")).not.toContainText("Dee");
});
