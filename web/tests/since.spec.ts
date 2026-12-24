import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { itemRef, commands, type Author } from "@rooms/core";
import { createRoom, createTeam, signUp, uid } from "./helpers";
import { e2eStore } from "./seed-team";

const shots = "test-results/polish-b";

test("since you were last here: private, stays until Seen, never past the newest change", async ({ page, browser }) => {
  const store = await e2eStore();
  test.skip(!store, "seeds the SQLite e2e store directly");
  if (!store) return;
  const id = uid();
  const emailA = `since-a-${id}@example.com`;
  const emailB = `since-b-${id}@example.com`;
  await signUp(page, "Avery Since", emailA);
  const teamSlug = await createTeam(page, `Since ${id}`);
  await createRoom(page, "Launch", { peopleOnly: false });
  const roomSlug = new URL(page.url()).pathname.split("/")[4];
  const path = `/t/${teamSlug}/r/${roomSlug}`;
  const team = (await store.getTeamBySlug(teamSlug))!;
  const room = (await store.getRoomBySlug(team.id, roomSlug))!;
  const a = (await store.getPersonByEmail(emailA))!;
  const cursorOfA = () => store.getReadCursor(room.id, a.id);
  const newestSeq = async () => (await store.timeline({ roomId: room.id, order: "desc", limit: 1 }))[0]?.seq ?? 0;
  const pill = (p: Page) => p.getByRole("button", { name: /since you were last here/ });
  const sheet = (p: Page) => p.getByRole("dialog", { name: "Since you were last here" });
  const openSheet = async (p: Page) => {
    await pill(p).click();
    await expect(sheet(p)).toBeVisible();
    return sheet(p);
  };

  // First visit: nothing shown, and counting starts.
  await expect.poll(cursorOfA).not.toBeNull();
  await expect(pill(page)).toHaveCount(0);
  const start = await cursorOfA();

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await signUp(pageB, "Blake Since", emailB);
  await expect(pageB.getByRole("heading", { name: "Create your team" })).toBeVisible();
  const b = (await store.getPersonByEmail(emailB))!;
  await store.putMembership({ teamId: team.id, personId: b.id, role: "member" });
  await store.addRoomMember({ roomId: room.id, personId: b.id });

  const ctx = { store };
  const author: Author = { personId: b.id, agentId: null };
  const post = async (draft: Parameters<typeof commands.postItem>[3]) => {
    const r = await commands.postItem(ctx, room.id, author, draft);
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.value.item;
  };
  const decision = await post({ kind: "decision", title: "How do we price?", options: [{ title: "Usage", summary: "Per seat." }, { title: "Flat", summary: "Simple." }] });
  if (decision.kind !== "decision") throw new Error("not a decision");
  await commands.decide(ctx, decision.id, author, decision.options[0].id);
  const task = await post({ kind: "task", title: "Write the pricing page" });
  await commands.claimTask(ctx, task.id, author);
  await commands.completeTask(ctx, task.id, author);
  await post({ kind: "message", body: "Pricing is in, have a look.", to: { personId: a.id } });
  // Avery's own newer finished tasks (not news to Avery) push Blake's behind "Show all".
  const own: Author = { personId: a.id, agentId: null };
  for (let i = 1; i <= 3; i++) {
    const r = await commands.postItem(ctx, room.id, own, { kind: "task", title: `Older chore ${i}` });
    if (!r.ok) throw new Error(JSON.stringify(r));
    await commands.claimTask(ctx, r.value.item.id, own);
    await commands.completeTask(ctx, r.value.item.id, own);
  }

  await page.goto(path);
  await openSheet(page);
  await expect(sheet(page)).toContainText("How do we price?");
  await expect(sheet(page)).toContainText("Write the pricing page");
  await expect(sheet(page)).toContainText("Pricing is in");

  // Looking is not reading: a reload keeps the pill and the cursor.
  await page.reload();
  await expect(pill(page)).toBeVisible();
  expect(await cursorOfA()).toBe(start);

  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${shots}/pill-1440.png` });
  await openSheet(page);
  await page.waitForTimeout(500); // let the motion settle for the picture
  await page.screenshot({ path: `${shots}/sheet-1440.png` });
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await pill(page).boundingBox())!.height).toBe(44);
  // On a phone the pill shares the bar's line, so the panel keeps its place.
  const bar = (await page.locator(".rs-people").boundingBox())!;
  const at = (await pill(page).boundingBox())!;
  expect(Math.abs(at.y + at.height / 2 - (bar.y + bar.height / 2))).toBeLessThan(2);
  await page.screenshot({ path: `${shots}/pill-390.png` });
  await openSheet(page);
  await expect(sheet(page).getByRole("button", { name: "Mark as seen" })).toBeInViewport();
  await page.waitForTimeout(500); // let the motion settle for the picture
  await page.screenshot({ path: `${shots}/sheet-390.png` });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });

  // A line that names an item opens it; it lights one time.
  await (await openSheet(page)).getByRole("link", { name: /Write the pricing page/ }).first().click();
  await expect(page).toHaveURL(/view=tasks/);
  await expect(page.locator(`[data-item-ref="${itemRef(task)}"][data-arrived]`)).toBeInViewport();
  await expect(page.getByRole("button", { name: "Show fewer" })).toBeVisible();
  await page.waitForTimeout(500); // let the motion settle for the picture
  await page.screenshot({ path: `${shots}/arrived-1440.png` });
  await expect(page.locator("[data-arrived]")).toHaveCount(0);
  // A half-written decision steps aside for the one asked for, and is kept.
  await page.getByRole("radio", { name: /^Decisions/ }).click();
  await page.getByRole("button", { name: "New decision" }).click();
  const form = page.getByRole("form", { name: "New decision" });
  await form.getByLabel("Question").fill("Who writes the note?");
  const priced = async () => {
    await (await openSheet(page)).getByRole("link", { name: /How do we price/ }).first().click();
    await expect(page).toHaveURL(new RegExp(`view=decisions&d=${itemRef(decision)}`));
  };
  await priced();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "How do we price?" })).toBeVisible();
  await expect(page.locator(`[data-item-ref="${itemRef(decision)}"][data-arrived]`)).toBeVisible();
  await expect(page.locator("[data-arrived]")).toHaveCount(1); // the list row, not the document as well
  await page.getByRole("button", { name: "New decision" }).click();
  await expect(form.getByLabel("Question")).toHaveValue("Who writes the note?");
  await form.getByRole("button", { name: "Cancel" }).click();
  // On a phone there is no list row beside it: the document's title lights.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${path}?view=tasks`);
  await priced();
  await expect(page.locator(`.dv-page [data-item-ref="${itemRef(decision)}"][data-arrived]`)).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });

  // Reduced motion: the pill only fades as it leaves.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const leaving = await page.locator(".since-at").evaluate((el) => {
    el.setAttribute("data-leaving", "true");
    const out = getComputedStyle(el).transform;
    el.removeAttribute("data-leaving");
    return out;
  });
  expect(leaving).toBe("none");
  await page.emulateMedia({ reducedMotion: null });
  await page.goto(path);

  // No read receipts: another member's page says nothing about anyone's cursor.
  const html = await (await pageB.request.get(path)).text();
  expect(html).not.toMatch(/readCursor|cursorSeq|last here|\bSeen\b/);

  // A tampered seq is held to the newest change.
  const newest = await newestSeq();
  await openSheet(page);
  await sheet(page).locator('input[name="seq"]').evaluate((el: HTMLInputElement) => (el.value = "999999"));
  await sheet(page).getByRole("button", { name: "Mark as seen" }).click();
  await expect(pill(page)).toHaveCount(0);
  await expect.poll(cursorOfA).toBe(newest);
  await page.reload();
  await expect(page.locator(".rs-root[data-ready]")).toBeVisible();
  await expect(pill(page)).toHaveCount(0);

  // New changes arrive on the open page; the sheet caps at five and counts the rest.
  for (let i = 1; i <= 7; i++) await post({ kind: "message", body: `Follow up ${i}`, to: { personId: a.id } });
  await expect(pill(page)).toHaveAccessibleName("7 new since you were last here");
  await openSheet(page);
  await expect(sheet(page).getByRole("listitem")).toHaveCount(5);
  await expect(sheet(page)).toContainText("and 2 more");
  expect(await cursorOfA()).toBe(newest);
  await contextB.close();
});
