import { expect, test } from "@playwright/test";
import { PASSWORD, createRoom, createTeam, openPeople, openTeamMenu, signUp, uid } from "./helpers";

test("sign-up to team, room, second person, agent token, revoke", async ({ browser }) => {
  const id = uid();
  const samEmail = `sam-${id}@example.com`;
  const alexEmail = `alex-${id}@example.com`;
  const teamName = `Team ${id}`;
  const roomName = `Launch ${id}`;
  const roomSlug = `launch-${id}`;

  const samCtx = await browser.newContext();
  const sam = await samCtx.newPage();
  await signUp(sam, "Sam Owner", samEmail);
  const team = await createTeam(sam, teamName);

  // Create a room.
  await createRoom(sam, roomName);
  await expect(sam.getByRole("heading", { name: roomName })).toBeVisible();
  await expect(sam).toHaveURL(new RegExp(`/t/${team}/r/${roomSlug}$`));
  await expect(sam.getByText("No decisions yet.")).toBeVisible();

  // A second person signs up.
  const alexCtx = await browser.newContext();
  const alex = await alexCtx.newPage();
  await signUp(alex, "Alex Member", alexEmail);
  await expect(alex.getByRole("heading", { name: "Create your team" })).toBeVisible();
  // Not yet in the team: team and room pages read as not found.
  expect((await alex.goto(`/t/${team}`))?.status()).toBe(404);
  expect((await alex.goto(`/t/${team}/r/${roomSlug}`))?.status()).toBe(404);

  // Owner adds Alex to the team, then tests invite-only + pre-adding a teammate with a room assignment.
  await sam.goto(`/t/${team}`);
  const teamMenu = await openTeamMenu(sam);
  await teamMenu.getByLabel(/Email/).fill(alexEmail);
  await teamMenu.getByRole("button", { name: "Add to team" }).click();
  await expect(sam.getByText("Alex Member is now in the team.")).toBeVisible();

  const priyaEmail = `priya-${id}@example.com`;
  try {
    await teamMenu.getByLabel(/Invite-only sign-up/).check();
    await expect(teamMenu.getByText("Sign-up is now invite-only.")).toBeVisible();

    const strangerCtx = await browser.newContext();
    const stranger = await strangerCtx.newPage();
    await signUp(stranger, "Stranger", `stranger-${id}@example.com`);
    await expect(stranger.locator("main [role=alert]")).toContainText("Sign-up is invite-only");
    await strangerCtx.close();

    // Owner pre-adds Priya (not yet signed up) and picks the room.
    await teamMenu.getByLabel(/Email/).fill(priyaEmail);
    await teamMenu.getByRole("checkbox", { name: roomName }).check();
    await teamMenu.getByRole("button", { name: "Add to team" }).click();
    await expect(teamMenu.getByText(`Pre-added ${priyaEmail}.`)).toBeVisible();
    await expect(teamMenu.getByText("Pre-added (awaiting sign-up)")).toBeVisible();
    await expect(teamMenu.getByText(priyaEmail, { exact: true })).toBeVisible();

    // Priya can sign up even while invite-only is ON, and lands straight in the team & pre-assigned room.
    const priyaCtx = await browser.newContext();
    const priya = await priyaCtx.newPage();
    await signUp(priya, "Priya Preadded", priyaEmail);
    await expect(priya).toHaveURL(new RegExp(`/t/${team}$`));
    await priya.goto(`/t/${team}/r/${roomSlug}`);
    await expect(priya.getByRole("heading", { name: roomName })).toBeVisible();
    await priyaCtx.close();
  } finally {
    await sam.goto(`/t/${team}`);
    const cleanupMenu = await openTeamMenu(sam);
    const inviteBox = cleanupMenu.getByLabel(/Invite-only sign-up/);
    if (await inviteBox.isChecked()) {
      await inviteBox.uncheck();
      await expect(cleanupMenu.getByText("Sign-up is open.")).toBeVisible();
    }
  }

  await sam.goto(`/t/${team}/r/${roomSlug}`);
  const people = await openPeople(sam);
  await expect(people.getByRole("listitem").filter({ hasText: "Priya Preadded" })).toBeVisible();
  await people.getByLabel("Add a team member to this room").selectOption({ label: "Alex Member" });
  await people.getByRole("button", { name: "Add to room" }).click();
  await expect(people.getByText("Everyone in the team is in this room.")).toBeVisible();
  await expect(people.getByRole("listitem").filter({ hasText: "Alex Member" })).toBeVisible();

  // Alex can now open the room, and is not an owner (no add-person form).
  await alex.goto(`/t/${team}/r/${roomSlug}`);
  await expect(alex.getByRole("heading", { name: roomName })).toBeVisible();
  await alex.goto(`/t/${team}`);
  const alexMenu = await openTeamMenu(alex);
  await expect(alexMenu.getByRole("button", { name: "Add to team" })).toHaveCount(0);

  // Sign-in works for Alex from a fresh context.
  const again = await (await browser.newContext()).newPage();
  await again.goto("/signin");
  await again.getByLabel("Email").fill(alexEmail);
  await again.getByLabel("Password").fill("wrong-password-123");
  await again.getByRole("button", { name: "Sign in" }).click();
  await expect(again.locator("main [role=alert]")).toContainText("not correct");
  await again.getByLabel("Password").fill(PASSWORD);
  await again.getByRole("button", { name: "Sign in" }).click();
  await expect(again).toHaveURL(new RegExp(`/t/${team}$`));

  // Agent token: shown once.
  await sam.goto(`/t/${team}/tokens`);
  await sam.getByLabel("Vendor").selectOption("cursor");
  await sam.getByLabel("Machine").fill("sam-mbp");
  await sam.getByLabel("Label (optional)").fill("Sam's Cursor");
  await sam.getByRole("button", { name: "Create token" }).click();
  const tokenEl = sam.getByTestId("token-value");
  await expect(tokenEl).toBeVisible();
  const token = (await tokenEl.textContent()) ?? "";
  expect(token).toMatch(/^rooms_agent_/);
  await expect(sam.getByText("/api/mcp").first()).toBeVisible();
  await expect(sam.getByText("mcpServers")).toContainText(token);
  await expect(sam.getByRole("button", { name: "Copy token" })).toBeVisible();

  await sam.reload();
  await expect(sam.getByTestId("token-value")).toHaveCount(0);
  await expect(sam.locator("body")).not.toContainText(token);
  await expect(sam.getByText("Sam's Cursor")).toBeVisible();
  await expect(sam.getByText(/Cursor on sam-mbp · created/)).toBeVisible();

  // Alex cannot see Sam's token; revoke it.
  await alex.goto(`/t/${team}/tokens`);
  await expect(alex.getByText("Sam's Cursor")).toHaveCount(0);

  await sam.getByRole("button", { name: "Disconnect Sam's Cursor" }).click();
  await expect(sam.getByText(/disconnected/)).toBeVisible();
  await expect(sam.getByRole("button", { name: /Disconnect/ })).toHaveCount(0);

  await samCtx.close();
  await alexCtx.close();
});

test("signed-out visitors cannot open team or room pages", async ({ page }) => {
  await page.goto("/t/some-team");
  await expect(page).toHaveURL(/\/signin/);
  await page.goto("/t/some-team/r/some-room");
  await expect(page).toHaveURL(/\/signin/);
  await page.goto("/t/some-team/tokens");
  await expect(page).toHaveURL(/\/signin/);
});

test("a person outside the team gets not found", async ({ browser }) => {
  const id = uid();
  const aCtx = await browser.newContext();
  const a = await aCtx.newPage();
  await signUp(a, "Owner A", `a-${id}@example.com`);
  const team = await createTeam(a, `Private ${id}`);
  await createRoom(a, "Secret");
  await expect(a.getByRole("heading", { name: /Secret/ })).toBeVisible();

  const bCtx = await browser.newContext();
  const b = await bCtx.newPage();
  await signUp(b, "Outsider B", `b-${id}@example.com`);
  await expect(b.getByRole("heading", { name: "Create your team" })).toBeVisible();
  for (const path of [`/t/${team}`, `/t/${team}/r/secret`, `/t/${team}/tokens`]) {
    const res = await b.goto(path);
    expect(res?.status()).toBe(404);
    await expect(b.getByText("could not be found")).toBeVisible();
  }
  await aCtx.close();
  await bCtx.close();
});

test("sign-up validates the password and email", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Short Pass");
  await page.getByLabel("Email").fill(`short-${uid()}@example.com`);
  await page.getByLabel("Password").fill("tooshort");
  await page.getByRole("button", { name: "Create account" }).click();
  // The browser blocks submit (minlength); still on the page.
  await expect(page).toHaveURL(/\/signup$/);

  const email = `dup-${uid()}@example.com`;
  await signUp(page, "First", email);
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  const other = await (await page.context().browser()!.newContext()).newPage();
  await signUp(other, "Second", email);
  await expect(other.locator("main [role=alert]")).toContainText("already exists");
});
