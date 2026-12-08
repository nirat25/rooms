import { describe, expect, it } from "vitest";
import { impactOf, type Item, type Link, type LinkKind } from "../src";
import { decision, evidence, message, task, T0 } from "./helpers";

const author = { personId: "p_sam", agentId: null };
let n = 0;
const link = (fromId: string, kind: LinkKind, toId: string, roomId = "room_1"): Link => ({
  id: `l${++n}`, roomId, fromId, toId, kind, author, createdAt: T0,
});
const ids = (entries: Array<{ item: Item }>) => entries.map((e) => e.item.id).sort();

// The Pricing example from the plan.
const d1 = decision({ id: "D1", number: 1, title: "Pricing" });
const d2 = decision({ id: "D2", number: 2, title: "Annual plan" });
const t3 = task({ id: "T3", number: 3, title: "Pricing page" });
const t4 = task({ id: "T4", number: 4, title: "Launch email" });
const ev1 = evidence({ id: "E1", subtype: "quote", body: "Customers asked for annual" });
const ev2 = evidence({ id: "E2", subtype: "risk", body: "Churn may rise" });
const pricing = {
  items: [d1, d2, t3, t4, ev1, ev2] as Item[],
  links: [
    link("T3", "implements", "D1"),
    link("T4", "derived_from", "D1"),
    link("D2", "derived_from", "D1"),
    link("E1", "supports", "D1"),
    link("E2", "supports", "D1"),
  ],
};

describe("impact of D-1 (Pricing)", () => {
  const r = impactOf(pricing, "D1")!;
  it("returns the pricing page, the launch email and the dependent decision", () => {
    expect(ids(r.impact)).toEqual(["D2", "T3", "T4"]);
    expect(r.impact.every((e) => e.depth === 1)).toBe(true);
  });
  it("lists evidence separately as basis, not as impact", () => {
    expect(ids(r.basis)).toEqual(["E1", "E2"]);
    expect(ids(r.impact)).not.toContain("E1");
  });
  it("names the link that reached each item", () => {
    expect(r.impact.find((e) => e.item.id === "T3")?.via.kind).toBe("implements");
  });
});

describe("impact from the other side", () => {
  it("the task's basis is the decision it implements, and it impacts nothing", () => {
    const r = impactOf(pricing, "T3")!;
    expect(r.impact).toEqual([]);
    expect(ids(r.basis)).toEqual(["D1"]);
  });
  it("D-2 has D-1 as its basis", () => {
    expect(ids(impactOf(pricing, "D2")!.basis)).toEqual(["D1"]);
  });
});

describe("traversal", () => {
  const t5 = task({ id: "T5", number: 5, title: "Annual banner" });
  const t6 = task({ id: "T6", number: 6, title: "Banner QA" });
  const data = {
    items: [...pricing.items, t5, t6],
    links: [...pricing.links, link("T5", "implements", "D2"), link("T6", "blocks", "T5")],
  };
  // T6 blocks T5: T5 is affected by T6, not the reverse.
  it("follows dependents transitively with depth numbers", () => {
    const r = impactOf(data, "D1")!;
    expect(ids(r.impact)).toEqual(["D2", "T3", "T4", "T5"]);
    expect(r.impact.find((e) => e.item.id === "T5")?.depth).toBe(2);
  });
  it("respects the depth limit", () => {
    expect(ids(impactOf(data, "D1", { maxDepth: 1 })!.impact)).toEqual(["D2", "T3", "T4"]);
    expect(impactOf(data, "D1", { maxDepth: 0 })!.impact).toEqual([]);
  });
  it("treats an outgoing blocks link as impact on the blocked item", () => {
    expect(ids(impactOf(data, "T6")!.impact)).toEqual(["T5"]);
    expect(ids(impactOf(data, "T5")!.related)).toEqual(["T6"]);
  });
  it("terminates on cycles and never lists the root", () => {
    const cyc = {
      items: [t3, t4],
      links: [link("T3", "derived_from", "T4"), link("T4", "derived_from", "T3")],
    };
    const r = impactOf(cyc, "T3", { maxDepth: 10 })!;
    expect(ids(r.impact)).toEqual(["T4"]);
  });
  it("returns each item once even when linked twice", () => {
    const dbl = { items: [d1, t3], links: [link("T3", "implements", "D1"), link("T3", "derived_from", "D1")] };
    expect(impactOf(dbl, "D1")!.impact.length).toBe(1);
  });
});

describe("related", () => {
  it("collects about, contradicts and supersedes in either direction", () => {
    const m = message({ id: "M1" });
    const ev = evidence({ id: "E9" });
    const old = decision({ id: "D0", number: 9 });
    const r = impactOf(
      { items: [d1, m, ev, old], links: [link("M1", "about", "D1"), link("E9", "contradicts", "D1"), link("D1", "supersedes", "D0")] },
      "D1",
    )!;
    expect(ids(r.related)).toEqual(["D0", "E9", "M1"]);
    expect(r.impact).toEqual([]);
    expect(r.basis).toEqual([]);
  });
});

describe("rooms", () => {
  it("ignores links and items from other rooms", () => {
    const foreign = task({ id: "TX", roomId: "room_2", number: 1 });
    const r = impactOf(
      { items: [d1, foreign], links: [link("TX", "implements", "D1", "room_2"), link("TX", "implements", "D1", "room_1")] },
      "D1",
    )!;
    expect(r.impact).toEqual([]);
  });
  it("returns null for an unknown item", () => {
    expect(impactOf(pricing, "nope")).toBeNull();
  });
});
