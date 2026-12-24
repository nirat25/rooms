import { expect, test, type Locator, type Page } from "@playwright/test";
import { PASSWORD, createRoom, createTeam, openPeople, openTeamMenu, openTeamSettings, signUp, uid } from "./helpers";
import { e2eStore } from "./seed-team";
import { limit } from "./limits";

// Keep in step with playwright.config.ts. Sign-up is single-use, so only one test signs this up.
const SITE_ADMIN = "site-admin@example.com";

/** In the open team menu: add an email, optionally with a room. */
async function addByEmail(menu: Locator, email: string, room?: string) {
  await menu.getByLabel(/Email/).fill(email);
  if (room) await menu.getByRole("checkbox", { name: room }).check();
  await menu.getByRole("button", { name: "Add to team" }).click();
}

/** Adds an email that is not in the team and returns the invite link shown for it. */
async function invite(menu: Locator, email: string, room?: string): Promise<string> {
  await addByEmail(menu, email, room);
  // The new link row is the one visible answer; the sentence is kept for screen readers.
  await expect(menu.getByRole("status").filter({ hasText: `Link made for ${email}. Send it to them.` })).toBeAttached();
  await expect(menu.getByText(email, { exact: true })).toHaveCount(1);
  const link = (await menu.getByTestId("invite-link").textContent()) ?? "";
  expect(link).toMatch(/\/invite\?token=[A-Za-z0-9_-]{43}$/);
  return link;
}

/** Fills the sign-up form. An invite link is opened first and followed to "Create an account". */
async function signUpAt(page: Page, url: string, name: string, email: string) {
  await page.goto(url);
  if (url.includes("/invite?")) {
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/signup\?invite=/);
  }
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

const REFUSED = "This invite link does not work for the account you are signed in with.";
const WRONG_EMAIL = "This invite link does not match this email address.";

test("sign-up to team, room, second person, agent token, revoke", async ({ browser }) => {
  // Four accounts and many first-time page compiles: on a busy machine this takes over three minutes.
  test.setTimeout(limit(360_000));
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

  // With no rooms, the one "New room" button sits in the empty card; createRoom opens it from there.
  await expect(sam.locator(".hw-empty").getByRole("button", { name: "New room" })).toBeVisible();
  await expect(sam.getByRole("button", { name: "New room" })).toHaveCount(1);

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

  // Typing the email of an existing account does not put it in the team: it only makes a link.
  await sam.goto(`/t/${team}`);
  const teamMenu = await openTeamMenu(sam);
  const alexLink = await invite(teamMenu, alexEmail);
  await expect(teamMenu.getByText("Alex Member")).toHaveCount(0);
  expect((await alex.goto(`/t/${team}`))?.status()).toBe(404);
  // A team owner who is not a site admin has no site-wide sign-up switch.
  await expect(teamMenu.getByLabel(/Invite-only sign-up/)).toHaveCount(0);

  // Signing up for an invited address without the link gives an account in no team,
  // and typing the address again does not add that account.
  const leeEmail = `lee-${id}@example.com`;
  await invite(teamMenu, leeEmail);
  const strangerCtx = await browser.newContext();
  const stranger = await strangerCtx.newPage();
  await signUpAt(stranger, "/signup", "Not Lee", leeEmail);
  await expect(stranger.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await sam.reload();
  const leeMenu = await openTeamMenu(sam);
  await invite(leeMenu, leeEmail);
  await expect(leeMenu.getByText("Not Lee")).toHaveCount(0);
  expect((await stranger.goto(`/t/${team}`))?.status()).toBe(404);

  // Another signed-in account with Alex's link is refused and learns no team name.
  await stranger.goto(alexLink);
  await expect(stranger.getByText(REFUSED)).toBeVisible();
  await expect(stranger.locator("body")).not.toContainText(teamName);
  await expect(stranger.getByRole("button", { name: /^Join/ })).toHaveCount(0);
  await expect(stranger.getByRole("button", { name: "Sign out" })).toBeVisible();
  await strangerCtx.close();
  // The dev server may have reloaded Sam's page while it first built /invite, so open the menu afresh.
  await sam.reload();
  const cleanup = await openTeamMenu(sam);
  await cleanup.getByRole("button", { name: `Remove invite for ${leeEmail}` }).click();
  await expect(cleanup.getByText(leeEmail, { exact: true })).toHaveCount(0);

  // Alex, signed out, signs in from the link, comes back to it and joins. The link then stops working.
  const joinCtx = await browser.newContext();
  const join = await joinCtx.newPage();
  await join.goto(alexLink);
  await expect(join.getByRole("heading", { name: "You are invited to a team" })).toBeVisible();
  await expect(join.locator("body")).not.toContainText(teamName);
  await join.getByRole("link", { name: "I have an account" }).click();
  await join.getByLabel("Email").fill(alexEmail);
  await join.getByLabel("Password").fill(PASSWORD);
  await join.getByRole("button", { name: "Sign in" }).click();
  await expect(join.getByRole("heading", { name: `Join ${teamName}?` })).toBeVisible();
  // Opening the link joined nothing: only the button does.
  expect((await alex.goto(`/t/${team}`))?.status()).toBe(404);
  await join.getByRole("button", { name: `Join ${teamName}` }).click();
  await expect(join).toHaveURL(new RegExp(`/t/${team}$`));
  await join.goto(alexLink);
  await expect(join.getByText(REFUSED)).toBeVisible();
  await joinCtx.close();

  const priyaEmail = `priya-${id}@example.com`;
  await sam.reload();
  const priyaMenu = await openTeamMenu(sam);
  // A refused address keeps what was typed and the rooms that were ticked.
  await addByEmail(priyaMenu, "priya at example", roomName);
  await expect(priyaMenu.getByText(/^Not a valid email address/)).toBeVisible();
  await expect(priyaMenu.getByLabel(/Email/)).toHaveValue("priya at example");
  await expect(priyaMenu.getByRole("checkbox", { name: roomName })).toBeChecked();
  const oldLink = await invite(priyaMenu, priyaEmail, roomName);
  // While the link is on screen the address is not listed a second time.
  await expect(priyaMenu.getByText("Invited, not joined yet")).toHaveCount(0);
  // Inviting again makes a new link and keeps the room picked the first time.
  await sam.reload();
  await expect(sam.getByTestId("invite-link")).toHaveCount(0);
  const again1 = await openTeamMenu(sam);
  await expect(again1.getByText("Invited, not joined yet")).toBeVisible();
  const link = await invite(again1, priyaEmail);
  expect(link).not.toBe(oldLink);
  await sam.reload();
  await expect((await openTeamMenu(sam)).getByText(`Rooms: ${roomName}`)).toBeVisible();

  // A replaced link, or the current link with another email, is refused and makes no account.
  const priyaCtx = await browser.newContext();
  const priya = await priyaCtx.newPage();
  await signUpAt(priya, oldLink, "Not Priya", priyaEmail);
  await expect(priya.locator("main [role=alert]")).toContainText(WRONG_EMAIL);
  const elseEmail = `else-${id}@example.com`;
  await signUpAt(priya, link, "Someone Else", elseEmail);
  await expect(priya.locator("main [role=alert]")).toContainText(WRONG_EMAIL);
  for (const email of [priyaEmail, elseEmail]) {
    await priya.goto("/signin");
    await priya.getByLabel("Email").fill(email);
    await priya.getByLabel("Password").fill(PASSWORD);
    await priya.getByRole("button", { name: "Sign in" }).click();
    await expect(priya.locator("main [role=alert]")).toContainText("not correct");
  }

  // The link with the invited email joins the team and the picked room, and uses up the invite.
  await signUpAt(priya, link, "Priya Preadded", priyaEmail);
  await expect(priya).toHaveURL(new RegExp(`/t/${team}$`));
  await priya.goto(`/t/${team}/r/${roomSlug}`);
  await expect(priya.getByRole("heading", { name: roomName })).toBeVisible();
  await priyaCtx.close();
  await sam.reload();
  const usedMenu = await openTeamMenu(sam);
  await expect(usedMenu.getByText("Priya Preadded")).toBeVisible();
  await expect(usedMenu.getByText("Invited, not joined yet")).toHaveCount(0);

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
  // A return address on another site is ignored: sign-in goes home.
  await again.goto("/signin?next=%2F%2Fevil.example%2F");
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
  await sam.getByText("For developers").click();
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
  await expect(sam.getByText("Sam's Cursor", { exact: true }).first()).toBeVisible();
  await expect(sam.getByText(/Cursor on sam-mbp · created/)).toBeVisible();

  // Alex cannot see Sam's token; revoke it.
  await alex.goto(`/t/${team}/tokens`);
  await expect(alex.getByText("Sam's Cursor")).toHaveCount(0);

  await sam.getByRole("button", { name: "Disconnect Sam's Cursor" }).click();
  await sam.getByRole("button", { name: "Disconnect this AI" }).click();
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
    await expect(b.getByRole("heading", { name: "Page not found" })).toBeVisible();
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
  const settingsPage = await adminCtx.newPage();
  await settingsPage.goto(`/t/${team}`);
  const settings = await openTeamSettings(settingsPage);
  const box = settings.getByLabel(/Invite-only sign-up/);
  try {
    // The admin log also calls a server action on this page: take the request that carries the switch.
    const sent = settingsPage.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"] && /value"\s+on\b/.test(r.postData() ?? ""));
    await box.check();
    const req = await sent;
    await expect(settings.getByText("Sign-up is now invite-only.")).toBeVisible();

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
    await expect(settings.getByText("Sign-up is open.")).toBeVisible();

    // Replay the admin's "switch it on" request with someone else's session: nothing changes.
    const headers = await req.allHeaders();
    delete headers.cookie;
    for (const key of Object.keys(headers)) if (key.startsWith(":")) delete headers[key];
    const replay = (page: Page) => page.request.post(req.url(), { headers, data: req.postDataBuffer()!, maxRedirects: 0 });
    expect((await replay(bob)).status()).toBe(404);
    await settingsPage.reload();
    await expect(box).not.toBeChecked();
    // Control: the same request with the admin's session does switch it on.
    expect((await replay(admin)).ok()).toBe(true);
    await settingsPage.reload();
    await expect(box).toBeChecked();
  } finally {
    await settingsPage.reload();
    if (await box.isChecked()) {
      await box.uncheck();
      await expect(settings.getByText("Sign-up is open.")).toBeVisible();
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

test("six people fit the team menu on a laptop; settings reads as one page", async ({ page, browser }) => {
  const store = await e2eStore();
  test.skip(!store, "seeds the SQLite e2e store directly");
  if (!store) return;
  test.setTimeout(limit(180_000)); // six sign-ups and every screen at two sizes
  const id = uid();
  await signUp(page, "Morgan Laptop", `menu-a-${id}@example.com`);
  const slug = await createTeam(page, `Menu ${id}`);
  const team = (await store.getTeamBySlug(slug))!;
  const other = await (await browser.newContext()).newPage();
  for (const [i, name] of ["Priya Raman", "Jonas Berg", "Alexandria Featherstonehaugh-Vantongeren", "Sam Ito", "Lee Okafor"].entries()) {
    const email = `menu-${i}-${id}@example.com`;
    await signUp(other, name, email);
    await expect(other.getByRole("heading", { name: "Create your team" })).toBeVisible();
    const person = (await store.getPersonByEmail(email))!;
    await store.putMembership({ teamId: team.id, personId: person.id, role: "member" });
    // The last one stays signed in, for the member's view of the settings page.
    if (i < 4) await other.context().clearCookies();
  }
  const out = "test-results/polish-b";
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/t/${slug}`);
    const menu = await openTeamMenu(page);
    await expect(menu.getByRole("link", { name: "Team settings" })).toBeVisible();
    if (w === 1440) await expect(menu.getByRole("link", { name: "Help" })).toBeInViewport();
    await page.waitForTimeout(500); // let the motion settle for the picture
    await page.screenshot({ path: `${out}/menu-${w}.png` });
    await menu.getByRole("button", { name: "Options for Priya Raman" }).click();
    await page.waitForTimeout(500); // let the motion settle for the picture
    await page.screenshot({ path: `${out}/menu-options-${w}.png` });
    await page.goto(`/t/${slug}`);
    const again = await openTeamMenu(page);
    await again.getByLabel("Email (one or more, comma-separated)").fill(`new-${w}-${id}@example.com`);
    await again.getByRole("button", { name: "Add to team" }).click();
    await expect(again.getByRole("button", { name: "Copy link" }).first()).toBeVisible();
    await page.waitForTimeout(500); // let the motion settle for the picture
    await page.screenshot({ path: `${out}/menu-invited-${w}.png` });
    await openTeamSettings(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/settings-${w}.png`, fullPage: true });
    await other.setViewportSize({ width: w, height: h });
    await other.goto(`/t/${slug}`);
    await openTeamSettings(other);
    await expect(other.getByRole("button", { name: "Delete this team" })).toHaveCount(0);
    await other.waitForTimeout(800);
    await other.screenshot({ path: `${out}/settings-member-${w}.png`, fullPage: true });
  }
  await other.context().close();
});
