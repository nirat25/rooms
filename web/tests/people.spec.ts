import { expect, test, type Locator, type Page } from "@playwright/test";
import { PASSWORD, createRoom, createTeam, openPeople, openTeamMenu, signUp, uid } from "./helpers";

// Keep in step with playwright.config.ts. Sign-up is single-use, so only one test signs this up.
const SITE_ADMIN = "site-admin@example.com";

/** In the open team menu: add an email, optionally with a room. */
async function addByEmail(menu: Locator, email: string, room?: string) {
  await menu.getByLabel(/Email/).fill(email);
  if (room) await menu.getByRole("checkbox", { name: room }).check();
  await menu.getByRole("button", { name: "Add to team" }).click();
}

/** Adds an email with no account and returns the invite link shown for it. */
async function invite(menu: Locator, email: string, room?: string): Promise<string> {
  await addByEmail(menu, email, room);
  await expect(menu.getByText(`Pre-added ${email}.`)).toBeVisible();
  const link = (await menu.getByTestId("invite-link").textContent()) ?? "";
  expect(link).toMatch(/\/signup\?invite=[A-Za-z0-9_-]{43}$/);
  return link;
}

/** Fills the sign-up form at an invite link (or any sign-up address). */
async function signUpAt(page: Page, url: string, name: string, email: string) {
  await page.goto(url);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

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

  // Owner adds Alex to the team, then pre-adds a teammate with a room assignment.
  await sam.goto(`/t/${team}`);
  const teamMenu = await openTeamMenu(sam);
  await addByEmail(teamMenu, alexEmail);
  await expect(sam.getByText(`Alex Member (${alexEmail}) is now in the team.`)).toBeVisible();
  // A team owner who is not a site admin has no site-wide sign-up switch.
  await expect(teamMenu.getByLabel(/Invite-only sign-up/)).toHaveCount(0);

  const priyaEmail = `priya-${id}@example.com`;
  const oldLink = await invite(teamMenu, priyaEmail, roomName);
  await expect(teamMenu.getByText("Pre-added (awaiting sign-up)")).toBeVisible();
  // Inviting again makes a new link and keeps the room picked the first time.
  await sam.reload();
  await expect(sam.getByTestId("invite-link")).toHaveCount(0);
  const again1 = await openTeamMenu(sam);
  const link = await invite(again1, priyaEmail);
  expect(link).not.toBe(oldLink);
  await expect(again1.getByText(`Rooms: ${roomName}`)).toBeVisible();

  // Knowing the email is not enough, and neither is a replaced link or a link used with another email.
  const priyaCtx = await browser.newContext();
  const priya = await priyaCtx.newPage();
  for (const url of ["/signup", oldLink]) {
    await signUpAt(priya, url, "Not Priya", priyaEmail);
    await expect(priya.locator("main [role=alert]")).toContainText("Open the invite link your team sent you.");
  }
  // Refused sign-ups made no account, so no membership; the invite is still pending.
  await priya.goto("/signin");
  await priya.getByLabel("Email").fill(priyaEmail);
  await priya.getByLabel("Password").fill(PASSWORD);
  await priya.getByRole("button", { name: "Sign in" }).click();
  await expect(priya.locator("main [role=alert]")).toContainText("not correct");
  await sam.reload();
  const pendingMenu = await openTeamMenu(sam);
  await expect(pendingMenu.getByText(priyaEmail, { exact: true })).toBeVisible();
  await expect(pendingMenu.getByText("Not Priya")).toHaveCount(0);

  // The link with a different email gives no team.
  const otherCtx = await browser.newContext();
  const other = await otherCtx.newPage();
  await signUpAt(other, link, "Someone Else", `else-${id}@example.com`);
  await expect(other.getByRole("heading", { name: "Create your team" })).toBeVisible();
  expect((await other.goto(`/t/${team}`))?.status()).toBe(404);
  await otherCtx.close();

  // The link with the invited email joins the team and the picked room, and uses up the invite.
  await signUpAt(priya, link, "Priya Preadded", priyaEmail);
  await expect(priya).toHaveURL(new RegExp(`/t/${team}$`));
  await priya.goto(`/t/${team}/r/${roomSlug}`);
  await expect(priya.getByRole("heading", { name: roomName })).toBeVisible();
  await priyaCtx.close();
  await sam.reload();
  const usedMenu = await openTeamMenu(sam);
  await expect(usedMenu.getByText("Priya Preadded")).toBeVisible();
  await expect(usedMenu.getByText("Pre-added (awaiting sign-up)")).toHaveCount(0);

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
  // The dev server may reload open pages while it first builds this route, which aborts the visit.
  await expect(async () => void (await sam.goto(`/t/${team}/tokens`))).toPass();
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

test("only a site admin can switch invite-only sign-up", async ({ browser }) => {
  const id = uid();
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await signUp(admin, "Site Admin", SITE_ADMIN);
  const team = await createTeam(admin, `Admin ${id}`);

  const bobCtx = await browser.newContext();
  const bob = await bobCtx.newPage();
  await signUp(bob, "Bob Owner", `bob-${id}@example.com`);
  await createTeam(bob, `Bob ${id}`);

  const menu = await openTeamMenu(admin);
  const box = menu.getByLabel(/Invite-only sign-up/);
  try {
    const sent = admin.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"]);
    await box.check();
    const req = await sent;
    await expect(menu.getByText("Sign-up is now invite-only.")).toBeVisible();

    const strangerCtx = await browser.newContext();
    const stranger = await strangerCtx.newPage();
    await signUp(stranger, "Stranger", `stranger-${id}@example.com`);
    await expect(stranger.locator("main [role=alert]")).toContainText("Sign-up is invite-only");

    // An invite link still works while sign-up is invite-only.
    const guestEmail = `guest-${id}@example.com`;
    await signUpAt(stranger, await invite(menu, guestEmail), "Invited Guest", guestEmail);
    await expect(stranger).toHaveURL(new RegExp(`/t/${team}$`));
    await strangerCtx.close();

    await box.uncheck();
    await expect(menu.getByText("Sign-up is open.")).toBeVisible();

    // Replay the admin's "switch it on" request with someone else's session: nothing changes.
    const headers = await req.allHeaders();
    delete headers.cookie;
    for (const key of Object.keys(headers)) if (key.startsWith(":")) delete headers[key];
    const replay = (page: Page) => page.request.post(req.url(), { headers, data: req.postDataBuffer()!, maxRedirects: 0 });
    expect((await replay(bob)).status()).toBe(404);
    await admin.reload();
    await openTeamMenu(admin);
    await expect(box).not.toBeChecked();
    // Control: the same request with the admin's session does switch it on.
    expect((await replay(admin)).ok()).toBe(true);
    await admin.reload();
    await openTeamMenu(admin);
    await expect(box).toBeChecked();
  } finally {
    await admin.goto(`/t/${team}`);
    await openTeamMenu(admin);
    if (await box.isChecked()) {
      await box.uncheck();
      await expect(menu.getByText("Sign-up is open.")).toBeVisible();
    }
    await adminCtx.close();
    await bobCtx.close();
  }
});

test("an owner cannot add people to a room they are not in", async ({ browser }) => {
  const id = uid();
  const aCtx = await browser.newContext();
  const a = await aCtx.newPage();
  await signUp(a, "Owner A", `owner-a-${id}@example.com`);
  const team = await createTeam(a, `Rooms ${id}`);
  await createRoom(a, "Open room");
  await a.goto(`/t/${team}`);
  const menu = await openTeamMenu(a);
  await expect(menu.getByRole("checkbox", { name: "Open room" })).toBeVisible();
  const memberEmail = `member-${id}@example.com`;
  const link = await invite(menu, memberEmail);

  // A plain member makes a room of their own; the owner is not in it.
  const bCtx = await browser.newContext();
  const b = await bCtx.newPage();
  await signUpAt(b, link, "Member B", memberEmail);
  await expect(b).toHaveURL(new RegExp(`/t/${team}$`));
  await createRoom(b, "Side room", { peopleOnly: true });

  await a.reload();
  const after = await openTeamMenu(a);
  await expect(after.getByRole("checkbox", { name: "Open room" })).toBeVisible();
  await expect(after.getByRole("checkbox", { name: "Side room" })).toHaveCount(0);

  // Even a hand-edited form cannot name that room. The member's own page knows its id.
  await b.goto(`/t/${team}`);
  const openBox = after.getByRole("checkbox", { name: "Open room" });
  const openId = await openBox.getAttribute("value");
  const sideId = ((await b.content()).match(/rom_[A-Za-z0-9]+/g) ?? []).find((x) => x !== openId);
  expect(sideId).toBeTruthy();
  await openBox.check();
  await openBox.evaluate((el, value) => ((el as HTMLInputElement).value = value), sideId!);
  const cId = `c-${id}@example.com`;
  const cLink = await invite(after, cId);
  const cCtx = await browser.newContext();
  const c = await cCtx.newPage();
  await signUpAt(c, cLink, "Person C", cId);
  await expect(c).toHaveURL(new RegExp(`/t/${team}$`));
  expect((await c.goto(`/t/${team}/r/side-room`))?.status()).toBe(404);
  await aCtx.close();
  await bCtx.close();
  await cCtx.close();
});
