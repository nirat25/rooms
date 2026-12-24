import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { commands, type Author } from "@rooms/core";
import { createRoom, createTeam, signUp, uid } from "./helpers";
import { e2eStore } from "./seed-team";

const shots = "test-results/since";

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
  const strip = (p: Page) => p.getByRole("region", { name: "Since you were last here" });

  // First visit: nothing shown, and counting starts.
  await expect.poll(cursorOfA).not.toBeNull();
  await expect(strip(page)).toHaveCount(0);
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

  await page.goto(path);
  await expect(strip(page)).toContainText("How do we price?");
  await expect(strip(page)).toContainText("Write the pricing page");
  await expect(strip(page)).toContainText("Pricing is in");

  // Looking is not reading: a reload keeps the strip and the cursor.
  await page.reload();
  await expect(strip(page)).toBeVisible();
  expect(await cursorOfA()).toBe(start);

  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${shots}/strip-1440.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(strip(page).getByRole("button", { name: "Mark as seen" })).toBeInViewport();
  await page.screenshot({ path: `${shots}/strip-390.png` });
  await page.setViewportSize({ width: 1440, height: 900 });

  // No read receipts: another member's page says nothing about anyone's cursor.
  const html = await (await pageB.request.get(path)).text();
  expect(html).not.toMatch(/readCursor|cursorSeq|last here|\bSeen\b/);

  // A tampered seq is held to the newest change.
  const newest = await newestSeq();
  await strip(page).locator('input[name="seq"]').evaluate((el: HTMLInputElement) => (el.value = "999999"));
  await strip(page).getByRole("button", { name: "Mark as seen" }).click();
  await expect(strip(page)).toHaveCount(0);
  await expect.poll(cursorOfA).toBe(newest);
  await page.reload();
  await expect(page.locator(".rs-root[data-ready]")).toBeVisible();
  await expect(strip(page)).toHaveCount(0);

  // New changes arrive on the open page; the strip caps at five and counts the rest.
  for (let i = 1; i <= 7; i++) await post({ kind: "message", body: `Follow up ${i}`, to: { personId: a.id } });
  await expect(strip(page).getByRole("listitem")).toHaveCount(5);
  await expect(strip(page)).toContainText("and 2 more");
  expect(await cursorOfA()).toBe(newest);
  await contextB.close();
});
