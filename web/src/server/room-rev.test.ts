import { describe, expect, it } from "vitest";
import {
  MemoryStore,
  commands,
  createAgent,
  createReadLink,
  revokeAgent,
  revokeReadLink,
  setPeopleOnly,
} from "@rooms/core";
import { seed } from "@rooms/core/testing/fixtures";
import { nextPollDelay } from "@/components/AutoRefresh";
import { computeRoomRev, etagFor, etagMatches } from "./room-rev";
import { buildDecisions, buildMessages, buildRoomViews, buildTasks } from "./views-build";

describe("etagFor / etagMatches", () => {
  it("matches weak, strong, multi-value and wildcard headers", () => {
    const rev = "r1-12-abc123";
    const tag = etagFor(rev);
    expect(tag).toBe('W/"r1-12-abc123"');
    expect(etagMatches(tag, rev)).toBe(true);
    expect(etagMatches(`"${rev}"`, rev)).toBe(true);
    expect(etagMatches(`W/"other", ${tag}`, rev)).toBe(true);
    expect(etagMatches("*", rev)).toBe(true);
    expect(etagMatches('W/"r1-11-abc123"', rev)).toBe(false);
    expect(etagMatches(null, rev)).toBe(false);
    expect(etagMatches("", rev)).toBe(false);
  });
});

describe("nextPollDelay", () => {
  it("doubles up to maxMs and clamps to [minMs, maxMs]", () => {
    const min = 5_000;
    const max = 60_000;
    let d = min;
    const seq: number[] = [];
    for (let i = 0; i < 6; i++) {
      d = nextPollDelay(d, min, max);
      seq.push(d);
    }
    expect(seq).toEqual([10_000, 20_000, 40_000, 60_000, 60_000, 60_000]);
    expect(nextPollDelay(500, min, max)).toBe(min);
  });
});

describe("computeRoomRev", () => {
  it("returns null for unknown team/room or non-member", async () => {
    const store = new MemoryStore();
    const s = await seed(store);

    expect(await computeRoomRev(store, "missing", "launch", s.sam)).toBeNull();
    expect(await computeRoomRev(store, "acme", "missing", s.sam)).toBeNull();
    // Ana is in acme, but not a member of launch.
    expect(await computeRoomRev(store, "acme", "launch", s.ana)).toBeNull();
    // Eve is in another team.
    expect(await computeRoomRev(store, "acme", "launch", s.eve)).toBeNull();
  });

  it("stays stable when nothing changes and advances on room, membership, link, agent and cross-room decision changes", async () => {
    const store = new MemoryStore();
    const s = await seed(store);

    const rev0 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev0).toMatch(/^r1-0-/);
    expect(await computeRoomRev(store, "acme", "launch", s.sam)).toBe(rev0);

    // 1. Item posted
    const taskRes = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
      kind: "task",
      title: "Draft launch post",
    });
    expect(taskRes.ok).toBe(true);
    if (!taskRes.ok) throw new Error("post task failed");
    const rev1 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev1).toMatch(/^r1-1-/);
    expect(rev1).not.toBe(rev0);

    // 2. Task claimed
    const claimRes = await commands.claimTask(s.ctx, taskRes.value.item.id, s.devAuthor);
    expect(claimRes.ok).toBe(true);
    const rev2 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev2).toMatch(/^r1-2-/);
    expect(rev2).not.toBe(rev1);

    // 3. Decision created and decided
    const decRes = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
      kind: "decision",
      title: "Pick launch date",
      options: [
        { title: "Monday", summary: "Early" },
        { title: "Wednesday", summary: "Midweek" },
      ],
    });
    expect(decRes.ok).toBe(true);
    if (!decRes.ok) throw new Error("post decision failed");
    const rev3 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev3).not.toBe(rev2);

    const decideRes = await commands.decide(s.ctx, decRes.value.item.id, s.samAuthor, "o1");
    expect(decideRes.ok).toBe(true);
    const rev4 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev4).not.toBe(rev3);

    // 4. Room member added and removed
    await store.addRoomMember({ roomId: s.launch.id, personId: s.ana.id });
    const rev5 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev5).not.toBe(rev4);

    await store.removeRoomMember(s.launch.id, s.ana.id);
    const rev6 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev6).not.toBe(rev5);

    // 5. Read link added and revoked
    const { readLink } = await createReadLink({
      roomId: s.launch.id,
      createdByPersonId: s.sam.id,
      createdAt: "2026-12-08T10:10:00.000Z",
    });
    await store.putReadLink(readLink);
    const rev7 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev7).not.toBe(rev6);

    await store.putReadLink(revokeReadLink(readLink, "2026-12-08T10:11:00.000Z"));
    const rev8 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev8).not.toBe(rev7);

    // 6. Agent added and revoked
    const extra = await createAgent({
      personId: s.sam.id,
      teamId: s.team.id,
      vendor: "cursor",
      machine: "sam-desk",
      label: "Sam's Cursor",
    });
    await store.putAgent(extra.agent);
    const rev9 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev9).not.toBe(rev8);

    await store.putAgent(revokeAgent(extra.agent, "2026-12-08T10:12:00.000Z"));
    const rev10 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev10).not.toBe(rev9);

    // 7. Room identity & peopleOnly update
    await store.putRoom({ ...s.launch, icon: "rocket", plate: "/rooms/plates/stone.jpg" });
    const rev11 = await computeRoomRev(store, "acme", "launch", s.sam);
    expect(rev11).not.toBe(rev10);

    const leads = { id: "room_leads", teamId: s.team.id, name: "Leads", slug: "leads" };
    await store.putRoom(leads);
    const po = await setPeopleOnly(store, leads.id, true);
    expect(po.ok).toBe(true);
    await store.addRoomMember({ roomId: leads.id, personId: s.sam.id });
    const leadsRev0 = await computeRoomRev(store, "acme", "leads", s.sam);
    expect(leadsRev0).toBeTruthy();

    // Cross-room decision in "site" (where sam is a member) updates the people-only room's decision log rev.
    const siteDec = await commands.postItem(s.ctx, s.site.id, s.samAuthor, {
      kind: "decision",
      title: "Cross-room decision",
      options: [
        { title: "A", summary: "Option A" },
        { title: "B", summary: "Option B" },
      ],
    });
    expect(siteDec.ok).toBe(true);
    const leadsRev1 = await computeRoomRev(store, "acme", "leads", s.sam);
    expect(leadsRev1).not.toBe(leadsRev0);
  });
});

describe("buildRoomViews", () => {
  it("matches individual buildDecisions, buildTasks and buildMessages outputs", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
      kind: "decision",
      title: "Pricing model",
      options: [
        { title: "Flat", summary: "Flat monthly" },
        { title: "Tiered", summary: "By seats" },
      ],
    });
    await commands.postItem(s.ctx, s.launch.id, s.devAuthor, {
      kind: "task",
      title: "Update billing copy",
    });
    await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
      kind: "message",
      body: "Hello @Dev",
    });

    const fixedNow = () => "2026-12-09T10:00:00.000Z";
    const [combined, decisions, tasks, messages] = await Promise.all([
      buildRoomViews(store, "acme", "launch", s.sam, fixedNow),
      buildDecisions(store, "acme", "launch", s.sam),
      buildTasks(store, "acme", "launch", s.sam, fixedNow),
      buildMessages(store, "acme", "launch", s.sam),
    ]);

    expect(combined).not.toBeNull();
    expect(combined!.decisions).toEqual(decisions);
    expect(combined!.tasks).toEqual(tasks);
    expect(combined!.messages).toEqual(messages);
    expect(await buildRoomViews(store, "acme", "launch", s.ana, fixedNow)).toBeNull();
  });
});
