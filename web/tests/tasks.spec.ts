import { mkdirSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createRoom, createTeam, openPeople, openTeamMenu, signUp, uid } from "./helpers";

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
  test.setTimeout(180_000);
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
  await menu.getByLabel("Email of an existing account").fill(`alex-${id}@example.com`);
  await menu.getByRole("button", { name: "Add to team" }).click();
  await expect(sam.getByText("Alex Member is now in the team.")).toBeVisible();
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
