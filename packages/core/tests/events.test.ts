import { describe, expect, it } from "vitest";
import { MemoryStore, commands, eventKinds, newId, replay } from "../src";
import { seed } from "../src/testing/fixtures";

describe("replay", () => {
  it("is empty for no events", () => {
    const s = replay([]);
    expect(s.items.size).toBe(0);
    expect(s.links.size).toBe(0);
  });

  it("applies events in seq order regardless of input order, last write wins", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    const r = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "X" });
    if (!r.ok) throw new Error("post");
    await commands.claimTask(s.ctx, r.value.item.id, s.devAuthor);
    const events = await store.timeline({ roomId: s.launch.id });
    const state = replay([...events].reverse());
    expect((state.items.get(r.value.item.id) as { status: string }).status).toBe("claimed");
  });

  it("throws on a gap or mixed rooms: a corrupt log is not a user error", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "A" });
    await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "B" });
    await commands.postItem(s.ctx, s.site.id, s.samAuthor, { kind: "task", title: "C" });
    const launch = await store.timeline({ roomId: s.launch.id });
    const site = await store.timeline({ roomId: s.site.id });
    expect(() => replay([launch[1]!])).toThrow(RangeError);
    expect(() => replay([launch[0]!, site[0]!])).toThrow(RangeError);
  });

  it("does not alias event payloads", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "A" });
    const events = await store.timeline({ roomId: s.launch.id });
    const state = replay(events);
    (state.items.values().next().value as { title: string }).title = "changed";
    expect((events[0]!.payload.items[0] as { title: string }).title).toBe("A");
  });
});

describe("eventKinds", () => {
  it("lists item kinds and 'link' for link events", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    const a = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "A" });
    const b = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "B" });
    if (!a.ok || !b.ok) throw new Error("post");
    await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.value.item.id, b.value.item.id, "blocks");
    const [e1, , e3] = await store.timeline({ roomId: s.launch.id });
    expect(eventKinds(e1!)).toEqual(["task"]);
    expect(eventKinds(e3!)).toEqual(["link"]);
  });
});

describe("newId", () => {
  it("is sortable by creation order, even within one millisecond, and unique", () => {
    const ids = Array.from({ length: 500 }, () => newId("x", 1_800_000_000_000));
    expect(new Set(ids).size).toBe(500);
    expect([...ids].sort()).toEqual(ids);
    expect(newId("x", 1_800_000_000_001) > ids[499]!).toBe(true);
  });
});
