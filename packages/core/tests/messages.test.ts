import { describe, expect, it } from "vitest";
import { inboxFor, threadOf, threadRoot, type Item } from "../src";
import { decision, message, task } from "./helpers";

const sam = { personId: "p_sam", agentId: "agt_sam" };
const dev = { personId: "p_dev", agentId: "agt_dev" };
const at = (n: number) => `2026-12-08T10:00:0${n}.000Z`;

describe("inbox", () => {
  it("includes direct messages to the person and to any of their agents", () => {
    const items: Item[] = [
      message({ id: "m1", author: dev, to: { personId: "p_sam" }, createdAt: at(1) }),
      message({ id: "m2", author: dev, to: { agentId: "agt_sam2" }, createdAt: at(2) }),
      message({ id: "m3", author: dev, to: { agentId: "agt_other" }, createdAt: at(3) }),
      message({ id: "m4", author: dev, createdAt: at(4) }),
    ];
    const ids = inboxFor(items, { personId: "p_sam", agentIds: ["agt_sam", "agt_sam2"] }).map((m) => m.id);
    expect(ids).toEqual(["m1", "m2"]);
  });

  it("includes a hand-off from one of the person's AIs to another of their AIs, but not an AI messaging itself", () => {
    const samCursor = { personId: "p_sam", agentId: "agt_sam_cursor" };
    const items: Item[] = [
      message({ id: "h1", author: sam, to: { agentId: "agt_sam_cursor" }, createdAt: at(1) }),
      message({ id: "h2", author: samCursor, to: { agentId: "agt_sam_cursor" }, createdAt: at(2) }),
      message({ id: "h3", author: sam, to: { personId: "p_sam" }, createdAt: at(3) }),
    ];
    const ids = inboxFor(items, { personId: "p_sam", agentIds: ["agt_sam", "agt_sam_cursor"] }).map((m) => m.id);
    expect(ids).toEqual(["h1"]);
  });

  it("includes replies by others in a thread the person started, at any depth, on any item kind", () => {
    const items: Item[] = [
      decision({ id: "d1", author: dev }),
      task({ id: "t1", author: sam }),
      message({ id: "r1", author: dev, parentId: "t1", createdAt: at(1) }),
      message({ id: "r2", author: sam, parentId: "r1", createdAt: at(2) }), // own reply
      message({ id: "r3", author: dev, parentId: "r2", createdAt: at(3) }),
      message({ id: "x1", author: dev, parentId: "d1", createdAt: at(4) }), // dev's own thread
    ];
    expect(inboxFor(items, { personId: "p_sam", agentIds: [] }).map((m) => m.id)).toEqual(["r1", "r3"]);
    expect(inboxFor(items, { personId: "p_dev", agentIds: [] }).map((m) => m.id)).toEqual([]);
  });

  it("gives the thread starter's inbox the replies of a thread they started even without a recipient", () => {
    const items: Item[] = [
      message({ id: "top", author: dev, createdAt: at(1) }),
      message({ id: "re", author: sam, parentId: "top", createdAt: at(2) }),
    ];
    expect(inboxFor(items, { personId: "p_dev", agentIds: [] }).map((m) => m.id)).toEqual(["re"]);
  });

  it("never includes the person's own messages and keeps no read state", () => {
    const items: Item[] = [message({ id: "m1", author: sam, to: { personId: "p_sam" } })];
    expect(inboxFor(items, { personId: "p_sam", agentIds: [] })).toEqual([]);
    const m = message({ id: "m2", author: dev, to: { personId: "p_sam" } });
    expect(Object.keys(m).join(",")).not.toMatch(/read|seen/i);
  });

  it("survives a parent cycle", () => {
    const items: Item[] = [
      message({ id: "a", author: dev, parentId: "b" }),
      message({ id: "b", author: dev, parentId: "a" }),
    ];
    expect(() => inboxFor(items, { personId: "p_sam", agentIds: [] })).not.toThrow();
  });
});

describe("threads", () => {
  const items: Item[] = [
    task({ id: "t1" }),
    message({ id: "r1", parentId: "t1", createdAt: at(1) }),
    message({ id: "r2", parentId: "r1", createdAt: at(2) }),
    message({ id: "other", createdAt: at(3) }),
  ];
  it("finds the root and all replies, oldest first", () => {
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(threadRoot(byId, byId.get("r2")!).id).toBe("t1");
    expect(threadRoot(byId, byId.get("other")!).id).toBe("other");
    expect(threadOf(items, "t1").map((m) => m.id)).toEqual(["r1", "r2"]);
  });
});
