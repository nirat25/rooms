import { describe, expect, it } from "vitest";
import { MemoryStore, commands, setPeopleOnly, type Person, type Room, type Store } from "@rooms/core";
import { seed, type Seed } from "@rooms/core/testing/fixtures";
import { FLOOR_SIZE, ROOM_PLATES } from "../ui/room-identity";
import { assignIdentities, buildHallway, buildRoomShell, initialsOf } from "./hallway-build";

async function setup(): Promise<{ store: Store; s: Seed }> {
  const store = new MemoryStore();
  return { store, s: await seed(store) };
}

const mk = (i: number, extra: Partial<Room> = {}): Room => ({
  id: `room_${String(i).padStart(3, "0")}`,
  teamId: "team_1",
  name: `Room number ${i}`,
  slug: `room-${i}`,
  ...extra,
});

describe("initials", () => {
  it("takes the first letter of the first two name parts", () => {
    expect(initialsOf("Maya Okafor")).toBe("MO");
    expect(initialsOf("  sam  ")).toBe("S");
    expect(initialsOf("Ana Maria de Souza")).toBe("AM");
  });
});

describe("room identity assignment", () => {
  it("puts 12 rooms on a floor, in creation order, and never repeats a plate on a floor", () => {
    const rooms = Array.from({ length: 30 }, (_, i) => mk(i));
    const ids = assignIdentities([...rooms].reverse()); // input order does not matter
    expect(ids.get("room_000")!.floor).toBe(1);
    expect(ids.get("room_011")!.floor).toBe(1);
    expect(ids.get("room_012")!.floor).toBe(2);
    expect(ids.get("room_029")!.floor).toBe(3);
    for (let floor = 1; floor <= 2; floor++) {
      const plates = rooms.filter((r) => ids.get(r.id)!.floor === floor).map((r) => ids.get(r.id)!.plate);
      expect(plates).toHaveLength(FLOOR_SIZE);
      expect(new Set(plates).size).toBe(FLOOR_SIZE);
    }
  });

  it("lets stored plates and icons win, and auto-picks around them", () => {
    const stored = ROOM_PLATES[3].src;
    const rooms = Array.from({ length: 12 }, (_, i) => mk(i, i === 11 ? { plate: stored, icon: "leaf" } : {}));
    const ids = assignIdentities(rooms);
    expect(ids.get("room_011")).toMatchObject({ plate: stored, icon: "leaf" });
    const others = rooms.slice(0, 11).map((r) => ids.get(r.id)!.plate);
    expect(others).not.toContain(stored);
    expect(new Set([...others, stored]).size).toBe(12);
  });

  it("falls back to an auto-picked icon when the stored one is unknown", () => {
    const ids = assignIdentities([mk(0, { name: "EU billing", icon: "nope" })]);
    expect(ids.get("room_000")!.icon).toBe("coin");
  });
});

describe("loadHallway (builder)", () => {
  it("lists only rooms the viewer is a member of, viewer first in people", async () => {
    const { store, s } = await setup();
    const h = await buildHallway(store, "acme", s.dev);
    expect(h!.rooms.map((r) => r.slug)).toEqual(["launch"]);
    expect(h!.rooms[0].people.map((p) => p.name)).toEqual(["Dev", "Sam"]);
    expect(h!.viewer.initials).toBe("D");
    expect(h!.team).toEqual({ slug: "acme", name: "Acme" });
    expect(await buildHallway(store, "acme", s.eve)).toBeNull();
    expect(await buildHallway(store, "nope", s.sam)).toBeNull();
  });

  it("gives each person a stable colour and lists their live AIs", async () => {
    const { store, s } = await setup();
    const a = await buildHallway(store, "acme", s.sam);
    const b = await buildHallway(store, "acme", s.dev);
    const samA = a!.rooms[0].people.find((p) => p.id === s.sam.id)!;
    const samB = b!.rooms[0].people.find((p) => p.id === s.sam.id)!;
    expect(samA.colorIndex).toBe(samB.colorIndex);
    expect(samA.colorIndex).toBeGreaterThanOrEqual(1);
    expect(samA.colorIndex).toBeLessThanOrEqual(12);
    expect(samA.ais).toEqual([{ vendor: "claude-code", machine: "sam-mbp" }]);
  });

  it("counts open work and waiting-on-you (a stance removes the wait)", async () => {
    const { store, s } = await setup();
    const d = await commands.postItem(s.ctx, "room_launch", s.samAuthor, {
      kind: "decision",
      title: "Pick a plan",
      options: [
        { title: "A", summary: "first" },
        { title: "B", summary: "second" },
      ],
    });
    if (!d.ok) throw new Error(d.errors.join("; "));
    const closed = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "decision", title: "Done one", options: [{ title: "A", summary: "x" }, { title: "B", summary: "y" }] });
    if (!closed.ok) throw new Error(closed.errors.join("; "));
    await commands.decide(s.ctx, closed.value.item.id, s.samAuthor, "o1");
    await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Do it" });

    let dev = (await buildHallway(store, "acme", s.dev))!.rooms[0];
    expect(dev).toMatchObject({ openDecisions: 1, openTasks: 1, waitingOnYou: 1 });
    expect(dev.latest?.who).toBe("Sam");
    await commands.setAgreement(s.ctx, d.value.item.id, s.devAuthor, "agrees");
    dev = (await buildHallway(store, "acme", s.dev))!.rooms[0];
    expect(dev.waitingOnYou).toBe(0);
    const sam = (await buildHallway(store, "acme", s.sam))!.rooms[0];
    expect(sam.waitingOnYou).toBe(1); // Sam never set a stance on his own decision
  });

  it("counts a reopened decision as waiting only for people with no stance", async () => {
    const { store, s } = await setup();
    const d = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "decision", title: "Pick", options: [{ title: "A", summary: "x" }, { title: "B", summary: "y" }] });
    if (!d.ok) throw new Error(d.errors.join("; "));
    await commands.setAgreement(s.ctx, d.value.item.id, s.devAuthor, "agrees");
    await commands.decide(s.ctx, d.value.item.id, s.samAuthor, "o1");
    expect((await buildHallway(store, "acme", s.sam))!.rooms[0].waitingOnYou).toBe(0);
    await commands.reopenDecision(s.ctx, d.value.item.id, s.samAuthor);
    expect((await buildHallway(store, "acme", s.sam))!.rooms[0].waitingOnYou).toBe(1);
    expect((await buildHallway(store, "acme", s.dev))!.rooms[0].waitingOnYou).toBe(0);
  });

  it("shows people-only rooms to their members as people-only, never to non-members", async () => {
    const { store, s } = await setup();
    await setPeopleOnly(store, "room_site", true, "2026-12-09T10:00:00.000Z");
    const sam = (await buildHallway(store, "acme", s.sam))!;
    expect(sam.rooms.find((r) => r.slug === "site")!.peopleOnly).toBe(true);
    expect(sam.rooms.find((r) => r.slug === "launch")!.peopleOnly).toBe(false);
    const dev = (await buildHallway(store, "acme", s.dev))!;
    expect(dev.rooms.map((r) => r.slug)).toEqual(["launch"]);
    expect(await buildRoomShell(store, "acme", "site", s.dev)).toBeNull();
  });

  it("reports canManage for team owners only", async () => {
    const { store, s } = await setup();
    expect((await buildHallway(store, "acme", s.sam))!.rooms[0].canManage).toBe(true);
    expect((await buildHallway(store, "acme", s.dev))!.rooms[0].canManage).toBe(false);
  });
});

describe("loadRoomShell (builder)", () => {
  it("returns counts, per-view waiting, read links and addable people", async () => {
    const { store, s } = await setup();
    await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "message", body: "Dev, can you check?", to: { personId: s.dev.id } });
    await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "message", body: "FYI" });
    const t = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Ship" });
    if (!t.ok) throw new Error(t.errors.join("; "));
    await commands.claimTask(s.ctx, t.value.item.id, s.devAuthor);
    await store.putReadLink({ id: "rdl_1", roomId: "room_launch", tokenHash: "a".repeat(64), createdByPersonId: s.sam.id, createdAt: "2026-12-09T10:00:00.000Z" });

    const shell = (await buildRoomShell(store, "acme", "launch", s.dev))!;
    expect(shell.room.slug).toBe("launch");
    expect(shell.counts).toEqual({ decisions: 0, tasks: 1, messages: 2 });
    expect(shell.waiting).toEqual({ decisions: 0, tasks: 1, messages: 1 });
    expect(shell.readLinks).toEqual([{ id: "rdl_1", createdAt: "2026-12-09T10:00:00.000Z" }]);
    expect(shell.addablePeople).toEqual([{ id: "p_ana", name: "Ana" }]);

    const reply = await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "message", body: "On it", parentId: (await store.listItems("room_launch")).find((i) => i.kind === "message" && i.to)!.id });
    if (!reply.ok) throw new Error(reply.errors.join("; "));
    expect((await buildRoomShell(store, "acme", "launch", s.dev))!.waiting.messages).toBe(0);
  });

  it("counts every decision and task in the tab, finished or not, so the tab matches its view", async () => {
    const { store, s } = await setup();
    const a = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "decision", title: "One", options: [{ id: "x", title: "X", summary: "x" }, { id: "y", title: "Y", summary: "y" }] });
    const b = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "decision", title: "Two", options: [{ id: "x", title: "X", summary: "x" }, { id: "y", title: "Y", summary: "y" }] });
    const t = await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Ship" });
    if (!a.ok || !b.ok || !t.ok) throw new Error("seed failed");
    await commands.decide(s.ctx, a.value.item.id, s.samAuthor, "x");
    await commands.claimTask(s.ctx, t.value.item.id, s.samAuthor);
    await commands.completeTask(s.ctx, t.value.item.id, s.samAuthor);
    const shell = (await buildRoomShell(store, "acme", "launch", s.sam))!;
    // One decision is decided and the only task is done: neither leaves the tab.
    expect(shell.counts).toMatchObject({ decisions: 2, tasks: 1 });
    expect(shell.room.openDecisions).toBe(1);
  });

  it("is null for a room the viewer is not in, or an unknown room", async () => {
    const { store, s } = await setup();
    expect(await buildRoomShell(store, "acme", "site", s.dev)).toBeNull();
    expect(await buildRoomShell(store, "acme", "nope", s.sam)).toBeNull();
    const outsider: Person = s.eve;
    expect(await buildRoomShell(store, "acme", "launch", outsider)).toBeNull();
  });
});
