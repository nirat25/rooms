import { mkdirSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { addTeammate, createRoom, createTeam, openPeople, openTeamMenu, signUp, uid } from "./helpers";
import { limit } from "./limits";

// The Decisions view: list, detail, stances, reopen request, evidence, and the decision log in a people-only room.
// Set DECISIONS_SHOTS=1 to write screenshots to test-results/decisions/.

const SHOTS = process.env.DECISIONS_SHOTS === "1";
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync("test-results/decisions", { recursive: true });
  await page.waitForTimeout(700); // let springs settle
  await page.screenshot({ path: `test-results/decisions/${name}.png` });
}

let rpcId = 1;
async function tool(request: APIRequestContext, token: string, name: string, args: Record<string, unknown>) {
  const res = await request.post("/api/mcp", {
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    data: { jsonrpc: "2.0", id: rpcId++, method: "tools/call", params: { name, arguments: args } },
  });
  const body = JSON.parse(await res.text());
  expect(res.status(), JSON.stringify(body)).toBe(200);
  expect(body.result.isError, JSON.stringify(body.result)).toBeFalsy();
  return body.result;
}

async function createToken(page: Page, team: string, vendor: string, machine: string, label: string): Promise<string> {
  await page.goto(`/t/${team}/tokens`);
  await page.getByText("For developers").click();
  await page.getByLabel("Vendor").selectOption(vendor);
  await page.getByLabel("Machine").fill(machine);
  await page.getByLabel("Label (optional)").fill(label);
  await page.getByRole("button", { name: "Create token" }).click();
  const el = page.getByTestId("token-value");
  await expect(el).toBeVisible();
  return ((await el.textContent()) ?? "").trim();
}

const switcherTab = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(name) });

test("decisions: list, detail, stance, reopen request, evidence, decision log", async ({ browser, request }) => {
  test.setTimeout(limit(240_000));
  const id = uid();
  const samEmail = `sam-${id}@example.com`;
  const devEmail = `dev-${id}@example.com`;
  const roomSlug = `pricing-${id}`;
  const errors: string[] = [];

  // Sam owns the team and the room; Dev joins both.
  const samCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const sam = await samCtx.newPage();
  sam.on("pageerror", (e) => errors.push(e.message));
  await signUp(sam, "Sam Owner", samEmail);
  const team = await createTeam(sam, `Team ${id}`);
  await createRoom(sam, `Pricing ${id}`);
  const devCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const dev = await devCtx.newPage();
  dev.on("pageerror", (e) => errors.push(e.message));
  await signUp(dev, "Dev Member", devEmail);
  await expect(dev.getByRole("heading", { name: "Create your team" })).toBeVisible();
  await sam.goto(`/t/${team}`);
  const menu = await openTeamMenu(sam);
  await addTeammate(menu, devEmail, dev);
  await sam.goto(`/t/${team}/r/${roomSlug}`);
  const people = await openPeople(sam);
  await people.getByLabel("Add a team member to this room").selectOption({ label: "Dev Member" });
  await people.getByRole("button", { name: "Add to room" }).click();
  await expect(people.getByText("Everyone in the team is in this room.")).toBeVisible();

  // Seed through MCP. D-1 is decided with a revisit promise, evidence for and against, and a challenge (reopen request).
  const samToken = await createToken(sam, team, "claude-code", "sam-mbp", "Sam's Claude Code");
  const post = (args: Record<string, unknown>) => tool(request, samToken, "room_post", { room: roomSlug, ...args });
  await post({
    kind: "decision",
    title: "How should Pro be priced?",
    options: [
      { title: "Usage-based", summary: "$12 a month plus $0.40 per active seat.", id: "usage" },
      { title: "Flat $29", summary: "Simple to explain.", id: "flat" },
    ],
  });
  await post({ kind: "decision", title: "Offer an annual plan?", options: [{ title: "Yes", summary: "Two months free." }, { title: "No", summary: "Keep monthly only." }] });
  await post({ kind: "evidence", subtype: "quote", body: "Teams want to pay for who uses it.", quote: "We only want to pay for active seats.", source: { label: "Customer call 3 Dec" }, links: [{ kind: "supports", to: "D-1" }] });
  await post({ kind: "evidence", subtype: "claim", body: "Usage pricing is easy to compare.", links: [{ kind: "supports", to: "D-1" }] });
  await tool(request, samToken, "room_decide", { room: roomSlug, decision: "D-1", action: "choose", option: "usage" });
  await tool(request, samToken, "room_decide", { room: roomSlug, decision: "D-1", action: "cut", option: "flat", reason: "Hides the cost of heavy teams." });
  await post({ kind: "check", decision: "D-1", condition: "churn passes 4%", owner: samEmail, dueOn: "2027-02-26" });
  await tool(request, samToken, "room_challenge", { room: roomSlug, target: "D-1", body: "Churn reached 4.6% in the Q4 export.", subtype: "claim" });
  await tool(request, samToken, "room_decide", { room: roomSlug, decision: "D-2", action: "agree" });

  // ---------- Dev: index and document ----------
  await dev.goto(`/t/${team}/r/${roomSlug}`);
  await expect(dev.locator(".rs-root[data-ready]")).toBeVisible();
  const list = dev.getByRole("navigation", { name: "Decisions" });
  // Both decisions wait on Dev: the reopen request (D-1) and the open question with no stance from him (D-2).
  await expect(list.locator("li")).toHaveCount(2);
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).toContainText("How should Pro be priced?");
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).toContainText("Waiting on you");
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).toContainText("Usage-based");
  await expect(dev.locator('.dv-row[data-item-ref="D-2"]')).toContainText("Offer an annual plan?");
  await expect(dev.locator('.dv-row[data-item-ref="D-2"]')).toContainText("Waiting on you");
  await expect(dev.locator('.dv-row[data-item-ref="D-2"]')).toContainText("Raised by Sam Owner");
  await expect(switcherTab(dev, "Decisions")).toHaveAttribute("aria-label", /waiting on you/);
  // The tab shows the total, the same number as the index.
  await expect(switcherTab(dev, "Decisions")).toHaveAttribute("aria-label", /Decisions \(2\)/);
  // With nothing chosen the document shows the first decision that waits on you.
  await expect(dev.getByRole("heading", { name: "Offer an annual plan?" })).toBeVisible();
  await expect(dev.locator('[data-item-ref="D-2"] button')).toHaveAttribute("aria-current", "true");
  await shot(dev, "list-1440");

  // ---------- Dev: stance ----------
  await dev.locator('[data-item-ref="D-2"] button').click();
  await expect(dev).toHaveURL(/view=decisions&d=D-2/);
  await expect(dev.getByRole("heading", { name: "Offer an annual plan?" })).toBeVisible();
  await expect(dev.locator(".dv-stand")).toContainText("Sam Owner");
  await expect(dev.locator(".dv-stand")).toContainText("Claude Code");
  await expect(dev.locator(".dv-stand")).toContainText("agreed");
  await expect(dev.getByRole("group", { name: "Where do you stand?" })).toBeVisible();
  // Your own row comes first and holds the choices. Nothing is selected until Dev chooses.
  await expect(dev.locator(".dv-stand li").first()).toHaveAttribute("data-you", "");
  await expect(dev.getByRole("button", { name: "Agree", exact: true })).toHaveAttribute("aria-pressed", "false");
  await shot(dev, "detail-before-1440");
  await dev.getByRole("button", { name: "I have a concern" }).click();
  await expect(dev.locator(".dv-you")).toContainText("You have a concern");
  const change = dev.getByRole("button", { name: "Change" });
  await expect(change).toBeFocused();
  await shot(dev, "detail-after-1440");
  // Change to Agree, then clear with Not yet.
  await change.click();
  await dev.getByRole("button", { name: "Agree", exact: true }).click();
  await expect(dev.locator(".dv-you")).toContainText("You agreed");
  await dev.getByRole("button", { name: "Change" }).click();
  await dev.getByRole("button", { name: "Not yet" }).click();
  await expect(dev.getByRole("group", { name: "Where do you stand?" })).toBeVisible();
  await expect(dev.locator(".dv-you")).not.toContainText("You agreed");
  // Agree for good: "Waiting on you" leaves the switcher once the reopen request is also answered (below).
  await dev.getByRole("button", { name: "Agree", exact: true }).click();
  await expect(dev.locator(".dv-you")).toContainText("You agreed");

  // ---------- Dev: reopen request on D-1 ----------
  await dev.locator('[data-item-ref="D-1"] button').click();
  await expect(dev).toHaveURL(/d=D-1/);
  await expect(dev.getByRole("heading", { name: "How should Pro be priced?" })).toBeVisible();
  const banner = dev.getByRole("group", { name: "Reopen request" });
  await expect(banner).toContainText("Waiting on you");
  // The band says who raised it and quotes the reason.
  await expect(banner).toContainText("Sam Owner via Claude Code asks to reopen: Churn reached 4.6% in the Q4 export.");
  // Options: chosen and cut with a reason.
  const opts = dev.locator(".dv-opts");
  await expect(opts.locator("li").nth(0)).toContainText("Chosen");
  await expect(opts.locator("li").nth(1)).toContainText("Cut");
  await expect(opts.locator("li").nth(1)).toContainText("Hides the cost of heavy teams.");
  // Evidence is open by default, in two columns, with neutral counts and neutral ink (no green or red).
  const ev = dev.locator(".dv-ev");
  await expect(ev.locator("h4")).toHaveText("Evidence");
  await expect(ev.getByText("We only want to pay for active seats.")).toBeVisible();
  await expect(ev.getByText("Customer call 3 Dec")).toBeVisible();
  const colour = (sel: string) => ev.locator(sel).first().evaluate((el) => getComputedStyle(el).color);
  const ink = await colour(".dv-evcol h5");
  expect(await ev.locator(".dv-evcol h5").nth(1).evaluate((el) => getComputedStyle(el).color)).toBe(ink);
  expect(ink).not.toBe("rgb(43, 106, 70)");
  expect(ink).not.toBe("rgb(194, 55, 31)");
  await expect(ev.locator(".dv-evcol").nth(1)).toContainText("Churn reached 4.6%");
  await expect(ev.locator(".dv-evcol").nth(0)).toContainText("Customer call 3 Dec");
  await shot(dev, "detail-reopen-1440");
  await banner.getByRole("button", { name: "Keep the decision" }).click();
  await expect(dev.getByText("You kept the decision.")).toBeVisible();
  await expect(banner).toHaveCount(0);
  // Undo takes back only your own keep: the banner and "Waiting on you" return. Then keep again.
  await dev.getByRole("button", { name: "Undo" }).click();
  await expect(dev.getByText("You took back your keep.")).toBeVisible();
  await expect(banner).toContainText("Waiting on you", { timeout: 15_000 });
  await banner.getByRole("button", { name: "Keep the decision" }).click();
  await expect(dev.getByText("You kept the decision.")).toBeVisible();
  await expect(banner).toHaveCount(0);
  await expect(dev.getByRole("heading", { name: "How should Pro be priced?" })).toBeVisible();
  // Waiting on you is gone here and in the switcher.
  await expect(switcherTab(dev, "Decisions")).not.toHaveAttribute("aria-label", /waiting on you/, { timeout: 15_000 });
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).not.toContainText("Waiting on you");
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).toContainText("Decided");
  await expect(dev.locator('.dv-row[data-item-ref="D-2"]')).toContainText("Open");

  // ---------- Phone width ----------
  await dev.setViewportSize({ width: 390, height: 844 });
  // Narrow: one decision at a time. D-1 is open, so go back to the list first.
  await dev.getByRole("button", { name: "All decisions" }).click();
  await expect(dev.getByRole("navigation", { name: "Decisions" })).toBeVisible();
  await shot(dev, "list-390");
  await expect(dev.locator('.dv-row[data-item-ref="D-1"]')).toContainText("Decided");
  await dev.locator('[data-item-ref="D-1"] button').click();
  // Below 1100 px it is one decision at a time: focus moves to the title, with no ring drawn around it.
  await expect(dev.getByRole("heading", { name: "How should Pro be priced?" })).toBeFocused();
  expect(await dev.getByRole("heading", { name: "How should Pro be priced?" }).evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("none");
  await expect(dev.locator(".dv-frac")).toHaveText(/\d of 2/);
  await shot(dev, "detail-390");
  await dev.getByRole("button", { name: "All decisions" }).click();
  await expect(dev.getByRole("navigation", { name: "Decisions" })).toBeVisible();
  await dev.setViewportSize({ width: 1440, height: 900 });

  // ---------- Leads: the decision log in a people-only room ----------
  await sam.goto(`/t/${team}`);
  await createRoom(sam, `Leads ${id}`, { peopleOnly: true });
  await expect(sam.getByRole("main").getByText("Humans only")).toHaveCount(1);
  const log = sam.locator(".dv-ledger");
  // The panel is titled for its scope; the table has one status word per row and a column for the room.
  await expect(sam.getByRole("heading", { name: "Decisions from every room", level: 2 })).toBeVisible();
  await expect(sam.getByText("2 decisions", { exact: true })).toHaveCount(0); // the tab carries the count
  await expect(switcherTab(sam, "Decisions")).toHaveAttribute("aria-label", /Decisions \(2\)/);
  await expect(log.getByRole("columnheader")).toHaveText(["Date", "Question", "Outcome", "Room", "Status"]);
  const rows = log.locator("tr.dv-logrow");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(`Pricing ${id}`);
  // Sam raised the challenge and Dev kept the decision, so everyone has answered: it stands, no "Rethink proposed".
  await expect(rows.filter({ hasText: "How should Pro be priced?" })).toContainText("Decided");
  await expect(rows.filter({ hasText: "How should Pro be priced?" })).not.toContainText("Rethink proposed");
  await expect(rows.filter({ hasText: "Offer an annual plan?" })).not.toContainText("Rethink proposed");
  // Every row names its room, repeated or not, and has a status.
  await expect(rows.nth(1)).toContainText(`Pricing ${id}`);
  for (let i = 0; i < 2; i++) await expect(rows.nth(i).locator(".dv-c-state")).not.toBeEmpty();
  await shot(sam, "leads-1440");
  await sam.setViewportSize({ width: 390, height: 844 });
  await shot(sam, "leads-390");
  await sam.setViewportSize({ width: 1440, height: 900 });
  await rows.filter({ hasText: "Offer an annual plan?" }).getByRole("link").click();
  await expect(sam).toHaveURL(new RegExp(`/r/${roomSlug}\\?view=decisions&d=D-2`));
  await expect(sam.getByRole("heading", { name: "Offer an annual plan?" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("decisions: a person opens a decision and records the outcome", async ({ browser }) => {
  test.setTimeout(limit(120_000));
  const id = uid();
  const sam = await (await browser.newContext()).newPage();
  const both = async (name: string) => {
    mkdirSync("test-results/people-create", { recursive: true });
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      await sam.setViewportSize({ width, height });
      await sam.screenshot({ path: `test-results/people-create/${name}-${width}.png`, fullPage: width === 390, animations: "disabled" });
    }
    await sam.setViewportSize({ width: 1440, height: 900 });
  };
  await sam.setViewportSize({ width: 1440, height: 900 });
  await signUp(sam, "Sam Owner", `sam-dec-${id}@example.com`);
  const team = await createTeam(sam, `Team ${id}`);
  await createRoom(sam, `Choose ${id}`);
  await sam.goto(`/t/${team}/r/choose-${id}?view=decisions`);
  await expect(sam.locator(".rs-root[data-ready]")).toBeVisible();

  /** The height of the line holding "New decision", and where an element sits inside the view. */
  const startLine = () => sam.locator(".dv-new").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const topOf = (selector: string, inside: string) => sam.locator(selector).evaluate((el, box) => Math.round(el.getBoundingClientRect().top - el.closest(box)!.getBoundingClientRect().top), inside);
  const line = await startLine();
  await sam.getByRole("button", { name: "New decision" }).click();
  const form = sam.getByRole("form", { name: "New decision" });
  await expect(form.getByLabel("Question")).toBeFocused();
  await form.getByLabel("Question").fill("Which day do we ship?");
  await form.getByLabel("Option 1").fill("Tuesday");
  await form.getByRole("button", { name: "Open decision" }).click();
  await expect(form.getByRole("alert")).toHaveText("Give at least two options.");
  // The sentence goes as soon as the field it names is edited.
  await form.getByLabel("Option 2").fill("T");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await expect(form.getByLabel("Option 1")).toHaveValue("Tuesday");
  await form.getByRole("button", { name: "Add option" }).click();
  await form.getByLabel("Option 2").fill("Thursday");
  // Removing a row puts the cursor in the row above, a frame later; whoever is already typing elsewhere keeps their place.
  const late = await form.evaluate(async (el) => {
    const frame = window.requestAnimationFrame;
    const held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (f) => held.push(f);
    el.querySelector<HTMLElement>('[aria-label="Remove option 3"]')!.click();
    el.querySelector<HTMLElement>('[name="context"]')!.focus();
    window.requestAnimationFrame = frame;
    held.forEach((f) => f(performance.now()));
    return { held: held.length, on: document.activeElement?.getAttribute("name") };
  });
  expect(late.held).toBeGreaterThan(0);
  expect(late.on).toBe("context");
  await expect(form.getByLabel("Option 3", { exact: true })).toHaveCount(0);
  await form.getByLabel("Context (optional)").fill("Support is thin on Fridays.");
  await both("new-decision");
  await form.getByRole("button", { name: "Open decision" }).click();
  await expect(sam.getByRole("status").filter({ hasText: "Decision opened." })).toBeVisible();
  await expect(sam.getByRole("heading", { name: "Which day do we ship?" })).toBeVisible();
  await expect(sam.getByRole("region", { name: "Notes" })).toContainText("Support is thin on Fridays.");
  await expect(sam.locator(".dv-new .sf-said")).toHaveText("Decision opened.");
  expect(await startLine()).toBe(line);

  // Leaving a half-written decision for another one keeps the words; Cancel lets them go.
  await sam.getByRole("button", { name: "New decision" }).click();
  await form.getByLabel("Question").fill("Who writes the note?");
  await form.getByLabel("Option 2").fill("Sam");
  await sam.locator(".dv-list").getByRole("button", { name: /Which day do we ship/ }).click();
  await expect(form).toHaveCount(0);
  await sam.getByRole("button", { name: "New decision" }).click();
  await expect(form.getByLabel("Question")).toHaveValue("Who writes the note?");
  await expect(form.getByLabel("Option 2")).toHaveValue("Sam");
  // They survive a look at another view, and a removed row does not come back with its old words.
  await form.getByRole("button", { name: "Add option" }).click();
  await form.getByLabel("Option 3", { exact: true }).fill("Nobody");
  await sam.getByRole("radio", { name: /^Tasks/ }).click();
  await expect(form).toHaveCount(0);
  await sam.getByRole("radio", { name: /^Decisions/ }).click();
  await sam.getByRole("button", { name: "New decision" }).click();
  await expect(form.getByLabel("Question")).toHaveValue("Who writes the note?");
  await expect(form.getByLabel("Option 3", { exact: true })).toHaveValue("Nobody");
  await form.getByRole("button", { name: "Remove option 3" }).click();
  await expect(form.getByLabel("Option 3", { exact: true })).toHaveCount(0);
  await form.getByRole("button", { name: "Add option" }).click();
  await expect(form.getByLabel("Option 3", { exact: true })).toHaveValue("");
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);
  await sam.getByRole("button", { name: "New decision" }).click();
  await expect(form.getByLabel("Question")).toHaveValue("");
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);

  await sam.getByRole("button", { name: "Record the outcome" }).click();
  await expect(sam.locator(".dv-stands")).toBeHidden();
  const rec = sam.getByRole("form", { name: "Record the outcome" });
  await rec.getByRole("button", { name: "Record the outcome" }).click();
  await expect(rec.getByRole("alert")).toHaveText("Pick one of the options.");
  await rec.getByRole("radio", { name: "Thursday" }).check();
  await rec.getByRole("button", { name: "Record the outcome" }).click();
  await expect(rec.getByRole("alert")).toHaveText("Give a short reason.");
  await rec.getByLabel("Reason").fill("It leaves Friday for fixes.");
  // The open form and its text survive the narrow breakpoint, both ways.
  await both("record-outcome");
  await expect(rec.getByLabel("Reason")).toHaveValue("It leaves Friday for fixes.");
  await expect(rec.getByRole("radio", { name: "Thursday" })).toBeChecked();
  await sam.emulateMedia({ reducedMotion: "reduce" });
  // Recorded on a phone: the confirmation takes a place in the top row, and the title stays put.
  await sam.setViewportSize({ width: 390, height: 844 });
  await expect(sam.locator(".dv-bar")).toBeVisible();
  const title = await topOf(".dv-title", ".dv-page");
  await rec.getByRole("button", { name: "Record the outcome" }).click();
  await expect(sam.locator(".dv-bar .sf-said")).toHaveText("Outcome recorded.");
  expect(await topOf(".dv-title", ".dv-page")).toBe(title);
  await sam.setViewportSize({ width: 1440, height: 900 });
  // The choice is drawn in front of the person and the other steps back; with reduced motion nothing travels.
  const moment = sam.locator(".dv-opts[data-moment]");
  await expect(moment.locator('li[data-chosen] .rc-tick[data-on]:not([data-on="false"])')).toHaveCount(1);
  expect(await moment.evaluate((el) => el.getAnimations({ subtree: true }).flatMap((a) => (a.effect as KeyframeEffect).getKeyframes()).filter((k) => "transform" in k).length)).toBe(0);
  await expect(moment.locator("li:not([data-chosen]) .dv-ot b")).toHaveCSS("opacity", "0.66");
  await expect(sam.locator(".dv-meta")).toContainText("Decided");
  await expect(sam.locator(".dv-meta")).toContainText("Sam Owner");
  await expect(sam.locator(".dv-outcome")).toHaveText("Thursday");
  await expect(sam.locator(".dv-why")).toHaveText("Why It leaves Friday for fixes.");
  await expect(sam.getByRole("region", { name: "Notes" })).not.toContainText("It leaves Friday for fixes.");
  await expect(sam.getByRole("button", { name: "Record the outcome" })).toHaveCount(0);
  await both("decided");

  // Nothing plays again on a fresh load.
  await sam.reload();
  await expect(sam.locator(".dv-outcome")).toHaveText("Thursday");
  await expect(sam.locator(".dv-opts[data-moment]")).toHaveCount(0);
});
