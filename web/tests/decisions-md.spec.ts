import { expect, test } from "@playwright/test";
import { commands } from "@rooms/core";
import { createRoom, createTeam, signUp, uid } from "./helpers";
import { e2eStore } from "./seed-team";

test("DECISIONS.md downloads for a member and for nobody else", async ({ page, browser, request }) => {
  const id = uid();
  const email = `md-${id}@example.com`;
  await signUp(page, "Morgan Md", email);
  const teamSlug = await createTeam(page, `Md ${id}`);
  await createRoom(page, "Launch", { peopleOnly: false });
  const roomSlug = new URL(page.url()).pathname.split("/")[4];
  const path = `/t/${teamSlug}/r/${roomSlug}/decisions.md`;

  const empty = await page.request.get(path);
  expect(empty.status()).toBe(200);
  expect(empty.headers()["content-type"]).toBe("text/markdown; charset=utf-8");
  expect(empty.headers()["content-disposition"]).toBe('attachment; filename="DECISIONS.md"');
  expect(empty.headers()["cache-control"]).toBe("no-store");
  expect(await empty.text()).toBe("# Decisions: Launch\n\nNo decisions yet.\n");

  const store = await e2eStore();
  if (store) {
    const team = (await store.getTeamBySlug(teamSlug))!;
    const room = (await store.getRoomBySlug(team.id, roomSlug))!;
    const person = (await store.getPersonByEmail(email))!;
    const author = { personId: person.id, agentId: null };
    const r = await commands.postItem({ store }, room.id, author, {
      kind: "decision",
      title: "How do we price?",
      options: [{ title: "Usage", summary: "Per seat." }, { title: "Flat", summary: "Simple." }],
    });
    if (!r.ok || r.value.item.kind !== "decision") throw new Error(JSON.stringify(r));
    await commands.decide({ store }, r.value.item.id, author, r.value.item.options[0].id);
    const md = await (await page.request.get(path)).text();
    expect(md).toContain("### D-1 How do we price?");
    expect(md).toContain("- By: Morgan Md");
  }

  const signedOut = await request.get(path, { maxRedirects: 0 });
  expect([307, 404]).toContain(signedOut.status());
  const context = await browser.newContext();
  const outsider = await context.newPage();
  await signUp(outsider, "Outsider", `out-${id}@example.com`);
  await expect(outsider.getByRole("heading", { name: "Create your team" })).toBeVisible();
  expect((await outsider.request.get(path)).status()).toBe(404);
  await context.close();
});
