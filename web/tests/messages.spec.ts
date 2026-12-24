import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { commands, createAgent, type Author } from "@rooms/core";
import { createSqliteStore } from "@rooms/store/sqlite";
import { createRoom, createTeam, signUp, uid } from "./helpers";
import { limit } from "./limits";

// The Messages view on 120 seeded messages over 20 days. Set MESSAGES_SHOTS=1 to write
// screenshots to test-results/messages/.

const SHOTS = process.env.MESSAGES_SHOTS === "1";
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync("test-results/messages", { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `test-results/messages/${name}.png` });
}

const DAY = 864e5;
const feed = (page: Page) => page.getByRole("log", { name: /Messages|Notes/ });
const rows = (page: Page) => page.locator(".mv-row");
const scroller = (page: Page) => page.locator(".rm-scroll").filter({ has: page.locator(".mv") });

/** Rows that a header above them cuts through (partly hidden): none may show at the top of the list. */
async function cutAtTop(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const head = document.querySelector<HTMLElement>(".mv-head")!.getBoundingClientRect();
    const stuck = [...document.querySelectorAll<HTMLElement>(".mv-dayh")].find((d) => Math.abs(d.getBoundingClientRect().top - head.bottom) < 2 && getComputedStyle(d).visibility !== "hidden");
    const edge = stuck ? stuck.getBoundingClientRect().bottom : head.bottom;
    const out: string[] = [];
    for (const r of document.querySelectorAll<HTMLElement>(".mv-row")) {
      const b = r.getBoundingClientRect();
      if (r.hasAttribute("data-cut") || stuck?.hasAttribute("data-over")) continue;
      if (b.top < edge - 1 && b.bottom > edge + 1) out.push(`${r.dataset.entry} is cut: top ${Math.round(b.top)}, header ends ${Math.round(edge)}`);
    }
    return out;
  });
}

/** Scrolls through the list and reports any day header that shows over no message, or two stuck headers at once. */
async function headerFaults(page: Page): Promise<string[]> {
  const found: string[] = [];
  const total = await scroller(page).evaluate((el) => el.scrollHeight - el.clientHeight);
  for (let n = 0; n <= 40; n++) {
    await scroller(page).evaluate((el, y) => (el.scrollTop = y), Math.round((total * n) / 40));
    await page.waitForTimeout(40);
    const here = await page.evaluate(() => {
      const sc = document.querySelector<HTMLElement>(".rm-scroll")!;
      const head = document.querySelector<HTMLElement>(".mv-head")!.getBoundingClientRect();
      const bottom = sc.getBoundingClientRect().bottom;
      const out: string[] = [];
      let stuck = 0;
      for (const h of document.querySelectorAll<HTMLElement>(".mv-dayh")) {
        if (getComputedStyle(h).visibility === "hidden") continue;
        const hb = h.getBoundingClientRect();
        if (hb.bottom <= head.bottom + 1 || hb.top >= bottom) continue; // not on screen
        if (hb.top < head.bottom + 2) stuck++;
        const rows = [...h.parentElement!.querySelectorAll<HTMLElement>(".mv-row")];
        if (hb.top >= head.bottom + 2) continue; // only a stuck header can sit over nothing; the rest flow with their rows
        const under = rows.some((r) => r.getBoundingClientRect().bottom > hb.bottom + 8);
        if (!under) out.push(`"${h.textContent}" shows over no message`);
      }
      if (stuck > 1) out.push(`${stuck} day headers stuck at once`);
      return out;
    });
    for (const f of here) found.push(`offset ${n}/40: ${f}`);
  }
  return found;
}

/** Writes 120 messages (people and an AI), a decision and a task into the room with a controlled clock. */
async function seedMessages(teamSlug: string, roomSlug: string, samEmail: string) {
  const dir = process.env.ROOMS_E2E_DIR;
  if (!dir || process.env.ROOMS_E2E_DATABASE_URL) return false;
  const store = createSqliteStore({ path: join(dir, "main.db") });
  await store.migrate();
  const team = (await store.getTeamBySlug(teamSlug))!;
  const room = (await store.getRoomBySlug(team.id, roomSlug))!;
  const sam = (await store.getPersonByEmail(samEmail))!;
  const dev = { id: `p_dev_${uid()}`, email: `dev-${uid()}@example.com`, name: "Dev Two" };
  await store.putPerson(dev);
  await store.putMembership({ teamId: team.id, personId: dev.id, role: "member" });
  await store.addRoomMember({ roomId: room.id, personId: dev.id });
  const { agent } = await createAgent({ personId: dev.id, teamId: team.id, vendor: "cursor", machine: "dev-mbp", label: "Dev's Cursor" });
  await store.putAgent(agent);

  let at = Date.now() - 21 * DAY;
  const ctx = { store, now: () => new Date((at += 1000)).toISOString() };
  const as = (a: Author) => a;
  const author: Author[] = [{ personId: sam.id, agentId: null }, { personId: dev.id, agentId: null }, { personId: dev.id, agentId: agent.id }];
  const day = (d: number, minute: number) => {
    // Local noon of the day, so the result does not depend on the time of day or the time zone.
    const now = new Date();
    at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 12, minute).getTime();
  };
  const decision = await commands.postItem(ctx, room.id, as(author[0]), {
    kind: "decision",
    title: "Pick a plan",
    options: [{ title: "Monthly", summary: "pay monthly" }, { title: "Annual", summary: "pay yearly" }],
  });
  const task = await commands.postItem(ctx, room.id, as(author[1]), { kind: "task", title: "Write the launch email" });
  if (!decision.ok || !task.ok) throw new Error("seed failed");
  for (let i = 1; i <= 120; i++) {
    day(20 - Math.floor((i - 1) / 6), ((i - 1) % 6) * 7);
    const who = author[i % 3];
    const parts = [`Message ${String(i).padStart(3, "0")}`];
    if (i % 10 === 0) parts.push("about the invoice");
    if (i % 15 === 0) parts.push("cc @Sam");
    const draft: { kind: "message"; body: string; parentId?: string } = { kind: "message", body: parts.join(" ") };
    if (i % 8 === 0) draft.parentId = decision.value.item.id;
    const r = await commands.postItem(ctx, room.id, as(who), draft);
    if (!r.ok) throw new Error(`seed ${i}: ${r.errors.join("; ")}`);
  }
  return true;
}

test("coming back to Messages keeps the reader's place when the room refreshes at the same moment", async ({ page }) => {
  test.setTimeout(limit(120_000));
  const id = uid();
  await page.setViewportSize({ width: 1440, height: 900 });
  const email = `sam-${id}@example.com`;
  await signUp(page, "Sam Owner", email);
  const team = await createTeam(page, `Team ${id}`);
  await createRoom(page, `Talk ${id}`);
  const roomUrl = new URL(page.url()).pathname;
  test.skip(!(await seedMessages(team, roomUrl.split("/")[4], email)), "needs the SQLite e2e store");
  await page.goto(`${roomUrl}?view=messages`);
  await expect(rows(page).last()).toContainText("Message 120");
  const found = page.locator(".lg-search-count");
  await page.getByRole("searchbox", { name: "Search messages" }).fill("Message");
  await expect(found).toHaveText(/\d+ found/);
  const sc = scroller(page);
  await sc.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await page.waitForTimeout(200);
  const place = await sc.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const row = [...el.querySelectorAll<HTMLElement>("[data-entry]")].find((n) => n.getBoundingClientRect().bottom > top + 1)!;
    return { id: row.dataset.entry!, offset: row.getBoundingClientRect().top - top };
  });
  const moved = () =>
    sc.evaluate((el, was) => {
      const row = el.querySelector<HTMLElement>(`[data-entry="${was.id}"]`);
      return row ? Math.abs(row.getBoundingClientRect().top - el.getBoundingClientRect().top - was.offset) : 9999;
    }, place);

  // A slow page change holds back the reply with the reader's list, so the room's own refresh and the list land together.
  await page.route("**/*", async (route) => {
    if (route.request().headers()["rsc"]) await new Promise((go) => setTimeout(go, 300));
    await route.fallback();
  });
  // Which of the two lands first varies, so go and come back a few times.
  for (let n = 1; n <= 8; n++) {
    await page.getByRole("radio", { name: /^Tasks/ }).click();
    await expect(page).toHaveURL(/view=tasks/);
    await expect(feed(page)).toHaveCount(0);
    await page.getByRole("radio", { name: /^Messages/ }).click();
    await expect(found).toHaveText(/\d+ found/); // the reader's own list is back
    await page.waitForTimeout(150);
    expect(await moved(), `return ${n}`).toBeLessThan(3);
  }
});

test("messages: 120 across days, search, filters, jump, paging, posting, sticky days", async ({ page }) => {
  test.setTimeout(limit(180_000));
  const id = uid();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const email = `sam-${id}@example.com`;
  await signUp(page, "Sam Owner", email);
  const team = await createTeam(page, `Team ${id}`);
  await createRoom(page, `Talk ${id}`);
  const roomUrl = new URL(page.url()).pathname;
  const slug = roomUrl.split("/")[4];
  test.skip(!(await seedMessages(team, slug, email)), "needs the SQLite e2e store");

  await page.goto(`${roomUrl}?view=messages`);
  await expect(feed(page)).toBeVisible();
  // At least one day header shows; one over no message stays hidden (data-empty).
  await expect(page.locator(".mv-dayh:not([data-empty])").first()).toBeVisible();

  // Opens scrolled to the bottom: the newest message is last and in view.
  const last = rows(page).last();
  await expect(last).toContainText("Message 120");
  await expect(last).toBeInViewport();
  expect(await rows(page).count()).toBeLessThanOrEqual(52);
  await shot(page, "messages-1440");

  // The thread is docked to the right edge of the room, tall, and the photo stays open on the left.
  const frame = await page.locator(".rm-frame").boundingBox();
  expect(frame!.x + frame!.width).toBeGreaterThan(1440 - 30);
  expect(frame!.width).toBeGreaterThan(560);
  expect(frame!.width).toBeLessThanOrEqual(640);
  expect(frame!.height).toBeGreaterThan(640);
  // The search field has no shadow of its own on the panel.
  expect(await page.locator(".mv .lg-search").evaluate((e) => getComputedStyle(e).boxShadow)).toBe("none");
  // The first message that shows is never cut by the header above it.
  expect(await cutAtTop(page)).toEqual([]);
  // The newest message rests right above the composer, with no empty band under it.
  const gap = await page.evaluate(() => document.querySelector(".mv-composer")!.getBoundingClientRect().top - [...document.querySelectorAll(".mv-row")].at(-1)!.getBoundingClientRect().bottom);
  expect(gap).toBeLessThan(24);
  // Reply references name the author and the first words, never an internal id.
  await expect(page.locator(".mv-rp").first()).toContainText("Sam Owner: Pick a plan");
  await expect(page.locator(".mv-rp").filter({ hasText: /\b[DT]-\d+\b/ })).toHaveCount(0);

  // AI authors read "Dev Two", a separator, then "Cursor"; names are bold, body text regular weight.
  const ai = page.locator('.mv-row[data-ai]').last();
  await expect(ai.locator(".mv-name")).toContainText("Dev Two");
  await expect(ai.locator(".mv-name .rm-author-app")).toHaveText("Cursor");
  await expect(ai.locator(".mv-name .rm-author-sep")).toHaveText("·");
  // The AI shows once: no badge on the avatar and no chip.
  await expect(page.locator(".rm-badge, .rm-appmark")).toHaveCount(0);
  expect(await ai.locator(".mv-name b").evaluate((e) => getComputedStyle(e).fontWeight)).toBe("700");
  expect(await ai.locator(".mv-body").evaluate((e) => getComputedStyle(e).fontWeight)).toBe("400");

  // No presence, read receipts or typing in the view.
  await expect(page.getByText(/\bseen\b|unread|typing|online/i)).toHaveCount(0);

  // Day headers are opaque and nothing shows under them: sample the header's box mid-scroll.
  await scroller(page).evaluate((el) => {
    const row = document.querySelectorAll<HTMLElement>(".mv-row")[24];
    const head = document.querySelector<HTMLElement>(".mv-head")!.getBoundingClientRect();
    el.scrollTop += row.getBoundingClientRect().top - head.bottom - 150;
  });
  await page.waitForTimeout(150);
  const covered = await page.evaluate(() => {
    const head = document.querySelector<HTMLElement>(".mv-head")!.getBoundingClientRect();
    const days = [...document.querySelectorAll<HTMLElement>(".mv-dayh")];
    // The day whose section still reaches well below the header is fully stuck (not being pushed up by the next day).
    const stuck = days.find((d) => {
      const sec = d.parentElement!.getBoundingClientRect();
      return sec.top < head.bottom - 20 && sec.bottom > head.bottom + 80;
    });
    if (!stuck) return { stuck: false, bad: [`head ${head.bottom}; days ${days.map((d) => Math.round(d.getBoundingClientRect().top)).join(",")}`] };
    const r = stuck.getBoundingClientRect();
    const bad: string[] = [];
    for (let x = r.left + 8; x < r.right - 8; x += (r.width - 16) / 8) {
      for (const y of [r.top + 2, r.top + r.height / 2, r.bottom - 2]) {
        const el = document.elementFromPoint(x, y);
        if (!el || !stuck.contains(el)) bad.push(`${Math.round(x)},${Math.round(y)}:${el?.className}`);
      }
    }
    const bg = getComputedStyle(stuck).backgroundColor;
    if (/rgba\(.*,\s*0(\.\d+)?\)$/.test(bg) || bg === "transparent") bad.push(`bg ${bg}`);
    return { stuck: true, bad };
  });
  expect(covered.bad).toEqual([]);
  expect(covered.stuck).toBe(true);

  // Paging up: more entries arrive and the reader keeps their place.
  await scroller(page).evaluate((el) => (el.scrollTop = el.scrollHeight));
  const before = await rows(page).count();
  const anchorId = await rows(page).first().getAttribute("data-entry");
  const anchor = page.locator(`[data-entry="${anchorId}"]`);
  const sc = scroller(page);
  const relBefore = await anchor.evaluate((el, s) => el.getBoundingClientRect().top - s.getBoundingClientRect().top, await sc.elementHandle());
  await sc.evaluate((el) => (el.scrollTop = 0));
  await expect.poll(() => rows(page).count()).toBeGreaterThan(before);
  await page.waitForTimeout(250);
  const relAfter = await anchor.evaluate((el, s) => el.getBoundingClientRect().top - s.getBoundingClientRect().top, await sc.elementHandle());
  // The anchor moved down by the new content, never jumped to the top: it is still below the sticky header.
  expect(relAfter).toBeGreaterThan(relBefore - 1);
  await sc.evaluate((el) => (el.scrollTop = el.scrollHeight));
  // Scrolling through the whole list: no header over nothing, never two stuck at once.
  expect(await headerFaults(page)).toEqual([]);
  await sc.evaluate((el) => (el.scrollTop = el.scrollHeight));

  // Search: one field, a count, warm highlight, Escape clears.
  const search = page.getByRole("searchbox", { name: "Search messages" });
  await search.fill("invoice");
  await expect(page.locator(".lg-search-count")).toHaveText("12 found");
  await expect(rows(page)).toHaveCount(12);
  await expect(page.locator(".mv mark").first()).toHaveText(/invoice/i);
  await shot(page, "messages-search-1440");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.locator(".lg-search-count")).toHaveCount(0);
  await expect(rows(page).last()).toContainText("Message 120");

  // Filters: People.
  const openFilter = async () => {
    await page.getByRole("button", { name: "Filter" }).click();
    return page.getByRole("dialog", { name: "Filter and jump" });
  };
  let pop = await openFilter();
  await pop.getByRole("radio", { name: /^People/ }).click();
  await expect(page.getByRole("button", { name: "Remove filter: People" })).toBeVisible();
  await expect(page.locator(".lg-search-count")).toHaveText(/\d+ found/);
  await expect(rows(page).last()).toContainText("Message 120");
  await expect(page.locator(".mv-row[data-ai]")).toHaveCount(0);
  await expect(page.locator(".mv-sys")).toHaveCount(0);
  await expect(page.locator(".lg-search-count")).toHaveText("80 found");
  await page.getByRole("button", { name: "Remove filter: People" }).click();
  await expect(page.locator(".lg-search-count")).toHaveCount(0);

  // Decisions & tasks: system lines and replies that link an item; links open that item's view.
  pop = await openFilter();
  await pop.getByRole("radio", { name: /^Decisions & tasks/ }).click();
  await expect(page.locator(".lg-search-count")).toHaveText("17 found");
  await expect(page.locator(".mv-sys")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Open decision: Sam Owner: Pick a plan" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Open decision: Sam Owner: Pick a plan" }).first().click();
  await expect(page).toHaveURL(/view=decisions/);
  await page.goBack();
  await expect(page).toHaveURL(/view=messages/);
  await expect(feed(page)).toBeVisible();
  // Coming back keeps the filter you left on.
  await expect(page.getByRole("button", { name: "Remove filter: Decisions & tasks" })).toBeVisible();
  await expect(page.locator(".lg-search-count")).toHaveText("17 found");
  await page.getByRole("button", { name: "Remove filter: Decisions & tasks" }).click();
  await expect(page.getByRole("button", { name: /Remove filter/ })).toHaveCount(0);
  // The count goes only when the unfiltered list has loaded; until then the old 17-row list still shows.
  await expect(page.locator(".lg-search-count")).toHaveCount(0);
  await expect(rows(page).last()).toContainText("Message 120");

  // Switching views and back keeps the search text and the scroll place.
  await search.fill("Message");
  await expect(page.locator(".lg-search-count")).toHaveText(/\d+ found/);
  await sc.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await page.waitForTimeout(200);
  const readerRow = await sc.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const row = [...el.querySelectorAll<HTMLElement>("[data-entry]")].find((n) => n.getBoundingClientRect().bottom > top + 1)!;
    return { id: row.dataset.entry!, offset: row.getBoundingClientRect().top - top };
  });
  // Leaving again at once, before the search has come back, keeps the place too.
  for (let n = 0; n < 3; n++) {
    await page.getByRole("radio", { name: /^Tasks/ }).click();
    await expect(page).toHaveURL(/view=tasks/);
    await expect(feed(page)).toHaveCount(0);
    await page.getByRole("radio", { name: /^Messages/ }).click();
    await expect(page).toHaveURL(/view=messages/);
    await expect(feed(page)).toBeVisible();
  }
  await page.getByRole("radio", { name: /^Tasks/ }).click();
  await expect(page).toHaveURL(/view=tasks/);
  await expect(feed(page)).toHaveCount(0);
  await page.getByRole("radio", { name: /^Messages/ }).click();
  await expect(search).toHaveValue("Message");
  await expect(page.locator(".lg-search-count")).toHaveText(/\d+ found/);
  await expect
    .poll(async () => {
      const o = await sc.evaluate((el, id) => {
        const row = el.querySelector<HTMLElement>(`[data-entry="${id}"]`);
        return row ? row.getBoundingClientRect().top - el.getBoundingClientRect().top : null;
      }, readerRow.id);
      return o === null ? 999 : Math.abs(o - readerRow.offset);
    })
    .toBeLessThan(3);
  await search.press("Escape");
  await expect(rows(page).last()).toContainText("Message 120");

  // Mentions of you: ink text, no box.
  pop = await openFilter();
  await pop.getByRole("radio", { name: /^Mentions of you/ }).click();
  await expect(page.locator(".lg-search-count")).toHaveText("8 found");
  await expect(rows(page)).toHaveCount(8);
  await expect(page.locator(".mv-at").first()).toHaveText("@Sam");
  expect(await page.locator(".mv-at").first().evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  await page.getByRole("button", { name: "Remove filter: Mentions of you" }).click();
  await expect(rows(page).last()).toContainText("Message 120");

  // Jump to a date: the list starts at the first message on or after it.
  const date = await page.evaluate(() => {
    const d = new Date(Date.now() - 5 * 864e5);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  pop = await openFilter();
  await expect(pop.getByRole("button", { name: "Yesterday" })).toBeVisible();
  await pop.getByLabel("Jump to a date").fill(date);
  await expect(page.getByRole("button", { name: /Remove filter: From/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to the latest" })).toBeVisible();
  // The token shows at once; the page arrives a moment later.
  await expect
    .poll(async () => Number(/Message (\d+)/.exec((await rows(page).first().locator(".mv-body").textContent()) ?? "")?.[1]))
    .toBeGreaterThanOrEqual(84);
  const firstText = (await rows(page).first().locator(".mv-body").textContent()) ?? "";
  expect(Number(/Message (\d+)/.exec(firstText)?.[1])).toBeLessThanOrEqual(100);
  await expect.poll(() => sc.evaluate((el) => el.scrollTop)).toBe(0);
  await page.getByRole("button", { name: "Back to the latest" }).click();
  await expect(rows(page).last()).toContainText("Message 120");
  await expect(page.getByRole("button", { name: "Back to the latest" })).toHaveCount(0);

  // Posting: Post is a lighter pill until there is text; Shift+Enter adds a line; Enter posts.
  const box = page.getByRole("textbox", { name: "Write to the room" });
  const post = page.getByRole("button", { name: "Post", exact: true });
  await expect(post).toHaveAttribute("aria-disabled", "true");
  await box.fill("First line");
  await expect(post).not.toHaveAttribute("aria-disabled", "true");
  await box.press("Shift+Enter");
  await box.pressSequentially("second line");
  await expect(box).toHaveValue("First line\nsecond line");
  expect(await page.locator(".mv-body", { hasText: "second line" }).count()).toBe(0);
  await shot(page, "messages-composer-1440");
  await box.press("Enter");
  await expect(page.locator(".mv-body", { hasText: "second line" })).toHaveCount(1);
  await expect(box).toHaveValue("");
  await expect(post).toHaveAttribute("aria-disabled", "true");
  await expect(rows(page).last().locator(".mv-body")).toHaveText("First line\nsecond line");
  await expect(page.locator(".mv-dayh").last()).toHaveText("Today");
  await expect(rows(page).last()).toBeInViewport();
  // The post stays after the room re-reads.
  await page.reload();
  await expect(rows(page).last()).toContainText("second line");

  // A post made while searching clears the search so the person sees it.
  await search.fill("invoice");
  await box.fill("Third one about nothing");
  await post.click();
  await expect(search).toHaveValue("");
  await expect(rows(page).last()).toContainText("Third one");

  // Small screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(rows(page).last()).toBeInViewport();
  await shot(page, "messages-390");
  await search.fill("invoice");
  await expect(page.locator(".lg-search-count")).toHaveText("12 found");
  await shot(page, "messages-search-390");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("messages: a people-only room says notes are for people only", async ({ page }) => {
  test.setTimeout(limit(90_000));
  const id = uid();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "Sam Owner", `sam-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  await createRoom(page, `Leads ${id}`, { peopleOnly: true });
  await page.goto(`${new URL(page.url()).pathname}?view=messages`);
  await expect(page.getByRole("log", { name: "Notes" })).toBeVisible();
  await expect(page.getByText("No notes yet.")).toBeVisible();
  const box = page.getByRole("textbox", { name: "Write a note" });
  await expect(box).toHaveAttribute("placeholder", /people only/i);
  await expect(page.getByRole("searchbox", { name: "Search notes" })).toBeVisible();
  await box.fill("Remember the offsite");
  await box.press("Enter");
  await expect(page.locator(".mv-row").last()).toContainText("Remember the offsite");
  await shot(page, "notes-1440");
});

test("messages: a sent line rises at once, keeps its text when sending fails, and leaves a reader who scrolled up", async ({ page }) => {
  test.setTimeout(limit(150_000));
  const id = uid();
  const email = `sam-${id}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "Sam Owner", email);
  const team = await createTeam(page, `Team ${id}`);
  await createRoom(page, `Launch ${id}`);
  const seeded = await seedMessages(team, `launch-${id}`, email);
  test.skip(!seeded, "needs the SQLite test store");
  await page.goto(`${new URL(page.url()).pathname}?view=messages`);
  await expect(rows(page).last()).toContainText("Message 120");

  // Server actions are held or cut here; everything else passes.
  let mode: "pass" | "fail" | "hold" | "lost" = "fail";
  let release = () => {};
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"] || mode === "pass") return route.fallback();
    if (mode === "fail") return route.abort();
    if (mode === "lost") {
      await route.fetch(); // the server has it; only the reply goes missing
      return route.abort();
    }
    await new Promise<void>((go) => (release = go));
    mode = "pass";
    return route.fallback();
  });

  const box = page.getByRole("textbox", { name: "Write to the room" });
  const mine = page.locator(".mv-out");
  await box.fill("Ship the pricing page on Friday");
  await box.press("Enter");
  await expect(mine).toHaveAttribute("data-state", "failed");
  await expect(mine).toContainText("No reply from the server. Try again: it will not post twice.");
  await expect(mine).toContainText("Ship the pricing page on Friday");
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  // The failed line is whole above the field, also after the field grows.
  const hidden = async () => {
    const button = (await mine.getByRole("button", { name: "Try again" }).boundingBox())!;
    const field = (await page.locator(".mv-composer").boundingBox())!;
    return button.y + button.height - field.y;
  };
  await expect.poll(hidden).toBeLessThanOrEqual(0);
  await box.fill("one\ntwo\nthree\nfour");
  await expect.poll(hidden).toBeLessThanOrEqual(0);
  await box.fill("");
  await shot(page, "send-failed");
  const search = page.getByRole("searchbox", { name: "Search messages" });
  await search.fill("nothing like this");
  await expect(mine).toHaveCount(0);
  await search.fill("");
  await expect(mine).toHaveCount(1);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(10); // the list is back before going on

  // Only the list scrolls. A frame with room to scroll can slide the whole list out of sight.
  const spare = () => page.locator(".rm-frame").first().evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(await spare()).toBeLessThanOrEqual(1);
  mode = "hold";
  await mine.getByRole("button", { name: "Try again" }).click();
  await expect(mine).toHaveAttribute("data-state", "sending");
  await expect(mine).toHaveCSS("animation-name", "mv-rise");
  await expect(mine).toBeInViewport();
  await shot(page, "send-waiting");
  release();
  await expect(mine).toHaveCount(0);
  await expect(page.locator(".mv-body", { hasText: "pricing page on Friday" })).toHaveCount(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  mode = "hold";
  await box.fill("And tell the list");
  await box.press("Enter");
  await expect(mine).toHaveCSS("animation-name", "mv-fade");
  release();
  await expect(mine).toHaveCount(0);

  // Scrolled up, a teammate's line does not move the reader; the way down is offered.
  const sc = scroller(page);
  await sc.evaluate((el) => (el.scrollTop -= 700));
  const top = await sc.evaluate((el) => el.scrollTop);
  const store = createSqliteStore({ path: join(process.env.ROOMS_E2E_DIR!, "main.db") });
  const t = (await store.getTeamBySlug(team))!;
  const room = (await store.getRoomBySlug(t.id, `launch-${id}`))!;
  const dev = (await store.listRoomMembers(room.id)).find((m) => m.personId.startsWith("p_dev_"))!;
  const posted = await commands.postItem({ store, now: () => new Date().toISOString() }, room.id, { personId: dev.personId, agentId: null }, { kind: "message", body: "Legal signed off" });
  expect(posted.ok).toBe(true);
  const down = page.getByRole("button", { name: "New messages" });
  await expect(down).toBeVisible({ timeout: 30_000 });
  expect(Math.abs((await sc.evaluate((el) => el.scrollTop)) - top)).toBeLessThan(3);
  await shot(page, "new-messages");
  await down.click();
  await expect(rows(page).last()).toContainText("Legal signed off");
  await expect(rows(page).last()).toBeInViewport();
  await expect(down).toHaveCount(0);

  // The server trims the text and shows the mention and the item its own way: still one line.
  mode = "pass";
  const task = await commands.postItem({ store, now: () => new Date().toISOString() }, room.id, { personId: dev.personId, agentId: null }, { kind: "task", title: "Check the numbers" });
  expect(task.ok).toBe(true);
  await box.fill("@Sam please check T-1 before the launch   ");
  await box.press("Enter");
  const line = page.locator(".mv-body", { hasText: "before the launch" });
  await expect(line).toHaveCount(1);
  await expect(mine).toHaveCount(0);
  await expect(line).toHaveCount(1);

  // The server stores a line and the reply is lost: trying again does not post it twice.
  mode = "lost";
  await box.fill("Ship it on Monday");
  await box.press("Enter");
  await expect(mine).toContainText("it will not post twice");
  mode = "pass";
  await mine.getByRole("button", { name: "Try again" }).click();
  await expect(mine).toHaveCount(0);
  await expect(page.locator(".mv-body", { hasText: "Ship it on Monday" })).toHaveCount(1);

  // A search typed while a send is held stays on screen when the reply lands. Server actions
  // run one at a time, so its own results arrive after the held post.
  let answered = 0;
  // Counted on the reply: some Chromium builds report a reply the app has read as an aborted request.
  page.on("response", (r) => void (r.request().method() === "POST" && r.request().headers()["next-action"] && answered++));
  const idle = release;
  mode = "hold";
  await box.fill("Slow to arrive");
  await box.press("Enter");
  await expect.poll(() => release !== idle).toBe(true);
  mode = "pass";
  await search.fill("Legal signed");
  await page.waitForTimeout(500); // past the debounce, so the search is queued before the read after the post
  // Once the results are up, the live list must not replace them, not even briefly.
  await page.evaluate(() => {
    let found = false;
    new MutationObserver(() => {
      const n = document.querySelectorAll(".mv-row").length;
      if (n === 1) found = true;
      else if (found) document.body.dataset.overwritten = "yes";
    }).observe(document.body, { childList: true, subtree: true });
  });
  answered = 0;
  release();
  await expect.poll(() => answered).toBeGreaterThanOrEqual(3); // the post, the search, the read after the post
  await page.waitForTimeout(500);
  await expect(rows(page)).toHaveCount(1);
  await expect(search).toHaveValue("Legal signed");
  await expect(page.locator("body")).not.toHaveAttribute("data-overwritten");
  await search.fill("");
  await expect(page.locator(".mv-body", { hasText: "Slow to arrive" })).toHaveCount(1);
  await expect(mine).toHaveCount(0);
});
