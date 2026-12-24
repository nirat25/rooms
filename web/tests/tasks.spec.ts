import { mkdirSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { addTeammate, createRoom, createTeam, openPeople, openTeamMenu, PASSWORD, signUp, uid } from "./helpers";
import { limit } from "./limits";

// The Tasks view: sections by status, claim / release / done, a claim race, keyboard focus.
// Set TASKS_SHOTS=1 to write screenshots to test-results/tasks/.

const SHOTS = process.env.TASKS_SHOTS === "1";
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync("test-results/tasks", { recursive: true });
  await page.waitForTimeout(700); // let springs settle
  await page.screenshot({ path: `test-results/tasks/${name}.png` });
}

let rpcId = 1;
async function rpc(request: APIRequestContext, token: string, method: string, params?: unknown) {
  const res = await request.post("/api/mcp", {
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    data: { jsonrpc: "2.0", id: rpcId++, method, ...(params ? { params } : {}) },
  });
  const text = await res.text();
  return { status: res.status(), body: text ? JSON.parse(text) : null };
}
async function tool(request: APIRequestContext, token: string, name: string, args: Record<string, unknown>) {
  const r = await rpc(request, token, "tools/call", { name, arguments: args });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect(r.body.result.isError, JSON.stringify(r.body.result)).toBeFalsy();
}

async function createToken(page: Page, team: string, machine: string): Promise<string> {
  await page.goto(`/t/${team}/tokens`);
  await page.getByText("For developers").click();
  await page.getByLabel("Vendor").selectOption("claude-code");
  await page.getByLabel("Machine").fill(machine);
  await page.getByRole("button", { name: "Create token" }).click();
  const el = page.getByTestId("token-value");
  await expect(el).toBeVisible();
  return ((await el.textContent()) ?? "").trim();
}

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const row = (page: Page, ref: string) => page.locator(`[data-item-ref="${ref}"]`);

test("tasks: sections, claim, release, done, keyboard, and a claim race", async ({ browser, request }) => {
  test.setTimeout(limit(180_000));
  const id = uid();
  const roomSlug = `tasks-${id}`;
  const sam = await (await browser.newContext()).newPage();
  const alex = await (await browser.newContext()).newPage();
  await sam.setViewportSize({ width: 1440, height: 900 });

  await signUp(sam, "Sam Owner", `sam-${id}@example.com`);
  const team = await createTeam(sam, `Team ${id}`);
  await createRoom(sam, `Tasks ${id}`);
  await signUp(alex, "Alex Member", `alex-${id}@example.com`);
  await expect(alex.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await sam.goto(`/t/${team}`);
  const menu = await openTeamMenu(sam);
  await addTeammate(menu, `alex-${id}@example.com`, alex);
  await sam.goto(`/t/${team}/r/${roomSlug}`);
  const people = await openPeople(sam);
  await people.getByLabel("Add a team member to this room").selectOption({ label: "Alex Member" });
  await people.getByRole("button", { name: "Add to room" }).click();
  await expect(people.getByText("Everyone in the team is in this room.")).toBeVisible();

  const alexToken = await createToken(alex, team, "alex-mbp");
  const post = (title: string, body?: string) => tool(request, alexToken, "room_post", { room: roomSlug, kind: "task", title, ...(body ? { body } : {}) });
  await rpc(request, alexToken, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "playwright", version: "1" } });

  // One task per state. T-1 and T-3 and T-4 are open, T-2 is held by Alex's AI, T-5 is done.
  await post("Draft the launch email", "Keep it under 120 words.");
  await post("Book the venue");
  await post("Collect three quotes");
  await post("Race task");
  await post("Print the badges");
  await tool(request, alexToken, "room_task", { room: roomSlug, task: "T-2", action: "claim" });
  await tool(request, alexToken, "room_task", { room: roomSlug, task: "T-5", action: "claim" });
  await tool(request, alexToken, "room_task", { room: roomSlug, task: "T-5", action: "done" });

  await sam.goto(`/t/${team}/r/${roomSlug}?view=tasks`);
  await expect(sam.locator(".tk[data-ready]")).toBeVisible();

  // Three lanes carry the status; the rows carry title, note, owner and one age phrase.
  await expect(sam.getByRole("heading", { name: /^Open\s*3$/ })).toBeVisible();
  await expect(sam.getByRole("heading", { name: /^In progress\s*1$/ })).toBeVisible();
  await expect(sam.getByRole("heading", { name: /^Done\s*1$/ })).toBeVisible();
  // The tab shows the total of the view: 5 tasks in all.
  await expect(sam.getByRole("radio", { name: /^Tasks/ })).toHaveAttribute("aria-label", /Tasks \(5\)/);
  await expect(section(sam, "Done").locator('[data-item-ref="T-5"]')).toBeVisible();
  await expect(sam.getByRole("button", { name: /^Show all/ })).toHaveCount(0); // Done shows up to 3 and offers the rest only past that
  await expect(section(sam, "Open").locator('[data-item-ref="T-1"]')).toContainText("Keep it under 120 words.");
  await expect(section(sam, "Open").locator('[data-item-ref="T-1"]')).toContainText("Opened today");
  await expect(row(sam, "T-2")).toContainText("Alex Member");
  await expect(row(sam, "T-2")).toContainText("Claude Code");
  await expect(row(sam, "T-2")).toContainText("Started today");
  await expect(row(sam, "T-2")).not.toContainText("In progress");
  await expect(row(sam, "T-2").getByRole("button")).toHaveCount(0); // not mine: no actions
  await expect(row(sam, "T-5")).toContainText(/Done \d+ \w{3}/);
  await expect(row(sam, "T-5").getByRole("button")).toHaveCount(0);
  await shot(sam, "tasks-1440");

  // Claim with the keyboard: the row moves to In progress and focus stays inside it.
  const claim = sam.getByRole("button", { name: "Claim: Collect three quotes" });
  await claim.focus();
  await sam.keyboard.press("Enter");
  await expect(section(sam, "In progress").locator('[data-item-ref="T-3"]')).toBeVisible();
  await expect(row(sam, "T-3")).toContainText("Sam Owner");
  await expect(sam.getByRole("heading", { name: /^Open\s*2$/ })).toBeVisible();
  await expect.poll(() => sam.evaluate(() => !!document.activeElement?.closest('[data-item-ref="T-3"]'))).toBe(true);

  // Release puts it back; claim again; mark done folds it into Done.
  await sam.getByRole("button", { name: "Release: Collect three quotes" }).click();
  await expect(section(sam, "Open").locator('[data-item-ref="T-3"]')).toBeVisible();
  await sam.getByRole("button", { name: "Claim: Collect three quotes" }).click();
  await expect(section(sam, "In progress").locator('[data-item-ref="T-3"]')).toBeVisible();
  await sam.getByRole("button", { name: "Mark done: Collect three quotes" }).click();
  await expect(section(sam, "Done").locator('[data-item-ref="T-3"]')).toBeVisible();
  await expect(sam.getByRole("heading", { name: /^Done\s*2$/ })).toBeVisible();
  await expect(row(sam, "T-3").getByRole("button")).toHaveCount(0);

  // A claim race: Alex's AI claims T-4 while Sam's page still shows Claim. One winner, a plain message.
  await sam.route(/_rsc=/, (r) => r.abort()); // hold the 5 s refresh so the stale Claim button stays
  const raceClaim = sam.getByRole("button", { name: "Claim: Race task" });
  await expect(raceClaim).toBeVisible();
  await tool(request, alexToken, "room_task", { room: roomSlug, task: "T-4", action: "claim" });
  await raceClaim.click();
  await sam.unroute(/_rsc=/);
  await expect(sam.locator(".tk [role=alert]")).toContainText("claimed this first", { timeout: 20_000 });
  await expect(sam.locator(".tk [role=alert]")).toContainText("Alex");
  await expect(section(sam, "In progress").locator('[data-item-ref="T-4"]')).toContainText("Alex Member");
  await expect(sam.locator('[data-item-ref="T-4"]')).toHaveCount(1);
  await expect(sam.getByRole("button", { name: "Claim: Race task" })).toHaveCount(0);

  // Phone width.
  await sam.setViewportSize({ width: 390, height: 844 });
  await expect(sam.locator(".tk")).toBeVisible();
  await shot(sam, "tasks-390");
  expect(await sam.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

const PEOPLE_SHOTS = "test-results/people-create";
async function both(page: Page, name: string) {
  mkdirSync(PEOPLE_SHOTS, { recursive: true });
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `${PEOPLE_SHOTS}/${name}-${width}.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

type Watch = { drew: boolean; moved: boolean };

/** Notes whether a finishing row drew its check, and whether anything travelled. */
/** Where the three headings, and what comes first under each, sit on the board. */
const tops = (page: Page) =>
  page.locator(".tk").evaluate((tk) => {
    const from = tk.getBoundingClientRect().top;
    const y = (el: Element) => Math.round(el.getBoundingClientRect().top - from);
    const lanes = [...tk.querySelectorAll(".tk-lane")];
    return { heads: lanes.map((l) => y(l.querySelector(".tk-sec")!)), firsts: lanes.map((l) => y(l.querySelector(".tk-row, .tk-none")!)) };
  });
async function watchFinish(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { watch: Watch; animate?: typeof Element.prototype.animate };
    w.watch = { drew: false, moved: false };
    const animate = (w.animate ??= Element.prototype.animate);
    Element.prototype.animate = function (frames, options) {
      if ((frames as Keyframe[]).some((f) => "transform" in f)) w.watch.moved = true;
      return animate.call(this, frames, options);
    };
    new MutationObserver(() => {
      if (document.querySelector('[data-finishing] .rc-tick[data-on]:not([data-on="false"])')) w.watch.drew = true;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
}
const finish = (page: Page) => page.evaluate(() => (window as unknown as { watch: Watch }).watch);

test("tasks: a person opens a task; blank title and outsiders are refused", async ({ browser }) => {
  test.setTimeout(limit(180_000));
  const id = uid();
  const sam = await (await browser.newContext()).newPage();
  const eve = await (await browser.newContext()).newPage();
  await sam.setViewportSize({ width: 1440, height: 900 });
  await signUp(sam, "Sam Owner", `sam-new-${id}@example.com`);
  const team = await createTeam(sam, `Team ${id}`);
  await createRoom(sam, `Open ${id}`);
  const url = `/t/${team}/r/open-${id}?view=tasks`;
  await sam.goto(url);
  await expect(sam.locator(".rs-root[data-ready]")).toBeVisible();

  const open = section(sam, "Open");
  const opener = open.getByRole("button", { name: "New task" });
  await opener.click();
  const form = sam.getByRole("form", { name: "New task" });
  await expect(form.getByLabel("Title")).toBeFocused();
  await sam.keyboard.press("Escape");
  await expect(opener).toBeFocused();

  await opener.click();
  await form.getByLabel("Details (optional)").fill("Kept after a refusal");
  await form.getByRole("button", { name: "Add task" }).click();
  await expect(form.getByRole("alert")).toHaveText("Give the task a title.");
  await expect(form.getByLabel("Details (optional)")).toHaveValue("Kept after a refusal");
  await form.getByLabel("Title").fill("Write the launch note");
  await both(sam, "new-task");
  await form.getByRole("button", { name: "Add task" }).click();
  await expect(open.locator(".tk-title", { hasText: "Write the launch note" })).toBeVisible();
  await expect(form).toHaveCount(0);
  const added = open.locator(".tk-row", { hasText: "Write the launch note" });
  await expect(added).toHaveClass(/rc-arrive/);
  // Every lane starts on one line. (polled: the new row may still be sliding in)
  await expect.poll(async () => new Set((await tops(sam)).firsts).size).toBe(1);
  const level = await tops(sam);
  expect(new Set(level.heads).size).toBe(1);

  // A dropped connection says so; it does not claim that someone else got there.
  await sam.route("**/*", (route) => (route.request().headers()["next-action"] ? route.abort() : route.fallback()));
  const claimNote = sam.getByRole("button", { name: "Claim: Write the launch note" });
  await claimNote.click();
  await expect(sam.locator(".tk .tk-msg")).toHaveText("Not claimed. Could not save. Check your connection and try again.");
  await expect(sam.locator(".tk [role=alert]")).toHaveCount(0);
  await expect(claimNote).not.toHaveAttribute("aria-disabled", "true");
  await sam.unroute("**/*");

  // Finishing: the check draws on the row, then the row slides to Done.
  const progress = section(sam, "In progress");
  const done = section(sam, "Done");
  await sam.getByRole("button", { name: "Claim: Write the launch note" }).click();
  await expect(progress.getByText("Write the launch note")).toBeVisible();
  // The confirmation sits on the heading's line, so nothing on the board moves.
  await expect(sam.locator(".tk .sf-said")).toHaveText("You claimed it.");
  // (polled: the claimed row is still sliding into its lane)
  await expect.poll(() => tops(sam)).toEqual(level);

  // A refused (here: lost) save puts the row back and says so.
  await sam.route("**/*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await sam.getByRole("button", { name: "Mark done: Write the launch note" }).click();
  await expect(sam.locator(".tk [role=status]")).toContainText("Not marked done.");
  await expect(progress.getByText("Write the launch note")).toBeVisible();
  await sam.unroute("**/*");

  await watchFinish(sam);
  await sam.getByRole("button", { name: "Mark done: Write the launch note" }).click();
  await expect(done.getByText("Write the launch note")).toBeVisible();
  expect(await finish(sam)).toEqual({ drew: true, moved: true });

  // With reduced motion the same finish only fades.
  await sam.emulateMedia({ reducedMotion: "reduce" });
  await opener.click();
  await form.getByLabel("Title").fill("Book the room");
  await form.getByRole("button", { name: "Add task" }).click();
  // On a phone too: the heading and the first row stay where they were.
  await sam.setViewportSize({ width: 390, height: 844 });
  await expect(sam.locator(".tk-row", { hasText: "Book the room" })).toBeVisible();
  const phone = await tops(sam);
  await sam.getByRole("button", { name: "Claim: Book the room" }).click();
  await expect(progress.getByText("Book the room")).toBeVisible();
  await expect(sam.locator(".tk .sf-said")).toHaveText("You claimed it.");
  expect((await tops(sam)).heads[0]).toBe(phone.heads[0]);
  await sam.setViewportSize({ width: 1440, height: 900 });
  await watchFinish(sam);
  await sam.getByRole("button", { name: "Mark done: Book the room" }).click();
  await expect(done.getByText("Book the room")).toBeVisible();
  expect(await finish(sam)).toEqual({ drew: true, moved: false });

  // Someone outside the room replays a real submit: the server refuses and nothing is written.
  await opener.click();
  await form.getByLabel("Title").fill("Sneaked in");
  await signUp(eve, "Eve Outside", `eve-${id}@example.com`);
  await expect(eve.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await sam.context().clearCookies();
  await sam.context().addCookies(await eve.context().cookies());
  await Promise.all([
    sam.waitForResponse((r) => r.request().method() === "POST"),
    form.getByRole("button", { name: "Add task" }).click(),
  ]);
  await sam.context().clearCookies();
  await eve.goto(url);
  await expect(eve.getByText("Write the launch note")).toHaveCount(0);
  // A fresh context signs Sam back in: the old one still holds in-flight session cookies.
  const back = await (await browser.newContext()).newPage();
  await back.goto("/signin");
  await back.getByLabel("Email").fill(`sam-new-${id}@example.com`);
  await back.getByLabel("Password").fill(PASSWORD);
  await back.getByRole("button", { name: "Sign in" }).click();
  await expect(back).not.toHaveURL(/\/signin/);
  await back.goto(url);
  await expect(back.locator(".tk-title", { hasText: "Write the launch note" })).toBeVisible();
  await expect(back.getByText("Sneaked in")).toHaveCount(0);
});
