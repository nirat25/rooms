import { expect, test } from "@playwright/test";
import { PASSWORD, createTeam, openTeamMenu, signUp, uid } from "./helpers";

// Runs against the second dev server, which sets ROOMS_ALLOWED_EMAILS
// (see playwright.config.ts).

test("sign-up is refused for an email outside ROOMS_ALLOWED_EMAILS", async ({ page }) => {
  await signUp(page, "Stranger", `stranger-${uid()}@example.com`);
  await expect(page.locator("main [role=alert]")).toContainText("Sign-up is not open to this email address.");
  await expect(page).toHaveURL(/\/signup$/);
});

test("sign-up works for an allowed email, ignoring case", async ({ page }) => {
  // Allowed emails are single-use per server run, so only this test uses them.
  await signUp(page, "Allowed", "ALLOWED-person@example.com");
  await createTeam(page, `Gated ${uid()}`);
});

test("an invite link works for its own email only, even off the allowed list", async ({ page, browser }) => {
  await signUp(page, "Second", "Second-Allowed@example.com");
  const team = await createTeam(page, `Invite ${uid()}`);
  const email = `outsider-${uid()}@example.com`;
  const menu = await openTeamMenu(page);
  await menu.getByLabel(/Email/).fill(email);
  await menu.getByRole("button", { name: "Add to team" }).click();
  const link = (await menu.getByTestId("invite-link").textContent()) ?? "";
  expect(link).toContain("/invite?token=");

  const ctx = await browser.newContext();
  const guest = await ctx.newPage();
  const tryAt = async (url: string, as: string) => {
    await guest.goto(url);
    if (url === link) await guest.getByRole("link", { name: "Create an account" }).click();
    await expect(guest).toHaveURL(/\/signup/);
    await guest.getByLabel("Name").fill("Outsider");
    await guest.getByLabel("Email").fill(as);
    await guest.getByLabel("Password").fill(PASSWORD);
    await guest.getByRole("button", { name: "Create account" }).click();
  };
  const error = guest.locator("main [role=alert]");
  await tryAt("/signup", email);
  // Without the link the invite changes nothing, and the answer does not show that one exists.
  await expect(error).toContainText("Sign-up is not open to this email address.");
  await tryAt(link, `other-${uid()}@example.com`);
  await expect(error).toContainText("This invite link does not match this email address.");
  await tryAt(link, email.toUpperCase());
  await expect(guest).toHaveURL(new RegExp(`/t/${team}$`));
  await ctx.close();
});
