import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { addTeammate, createTeam, go, openTeamMenu, openTeamSettings, signUp, uid } from "./helpers";

// The admin log: a team owner reads who did which admin action. A member never sees it.

async function account(browser: Browser, name: string, email: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await signUp(page, name, email);
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  return page;
}

async function openLog(settings: Locator): Promise<Locator> {
  const lines = settings.getByRole("list", { name: "Admin log lines" });
  await expect(lines).toBeVisible();
  return lines;
}

test("an owner reads the admin log; a member does not see it", async ({ browser }) => {
  test.slow();
  const id = uid();
  const mateEmail = `alex-${id}@example.com`;

  const owner = await account(browser, "Sam Owner", `sam-${id}@example.com`);
  const team = await createTeam(owner, `Loggers ${id}`);
  const mate = await account(browser, "Alex Mate", mateEmail);

  await go(owner, `/t/${team}/tokens`);
  await owner.getByText("For developers").click();
  await owner.getByLabel("Vendor").selectOption("claude-code");
  await owner.getByLabel("Machine").fill("sam-mbp");
  await owner.getByRole("button", { name: "Create token" }).click();
  await expect(owner.getByTestId("token-value")).toBeVisible();
  const token = ((await owner.getByTestId("token-value").textContent()) ?? "").trim();

  await owner.goto(`/t/${team}`);
  const menu = await openTeamMenu(owner);
  await addTeammate(menu, mateEmail, mate);

  const lines = await openLog(await openTeamSettings(owner));
  await expect(lines.getByText(`Sam Owner made an invite link for ${mateEmail}`)).toBeVisible();
  await expect(lines.getByText("Sam Owner created the agent token claude-code on sam-mbp")).toBeVisible();
  await expect(lines.getByText("Alex Mate joined the team")).toBeVisible();
  await expect(lines.getByRole("listitem").first()).toHaveText(/^\d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2} · Alex Mate joined the team$/);
  expect(await lines.textContent()).not.toContain(token);

  await lines.scrollIntoViewIfNeeded();
  await owner.screenshot({ path: "test-results/admin-log/open-1440.png" });
  await owner.setViewportSize({ width: 390, height: 844 });
  await lines.scrollIntoViewIfNeeded();
  await owner.screenshot({ path: "test-results/admin-log/open-390.png" });

  await mate.goto(`/t/${team}`);
  const theirs = await openTeamMenu(mate);
  await expect(theirs.getByText("Sam Owner", { exact: true })).toBeVisible();
  await expect(theirs.getByText("Admin log")).toHaveCount(0);
  const settings = await openTeamSettings(mate);
  await expect(settings.getByRole("region", { name: "Your account" })).toBeVisible();
  await expect(settings.getByText("Admin log")).toHaveCount(0);
});
