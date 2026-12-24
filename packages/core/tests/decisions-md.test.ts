import { describe, expect, it } from "vitest";
import { renderDecisionsMarkdown, type DecisionItem, type Item, type Link } from "../src";

const at = (d: string) => `2026-12-${d}T10:00:00.000Z`;
const base = { roomId: "r", author: { personId: "p1", agentId: null }, createdAt: at("01"), updatedAt: at("01"), version: 1 };
const options = [
  { id: "a", title: "Usage", summary: "Pay per\nactive seat." },
  { id: "b", title: "Flat", summary: "Simple.", cut: { reason: "Hides\nheavy teams." } },
];
const decision = (n: number, extra: Partial<DecisionItem>): DecisionItem => ({
  ...base,
  id: `d${n}`,
  kind: "decision",
  number: n,
  title: `Question ${n}`,
  status: "open",
  options,
  agreement: [],
  ...extra,
});
const render = (items: Item[], links: Link[] = []) =>
  renderDecisionsMarkdown({
    roomName: "Launch",
    items,
    links,
    personName: (id) => (id === "p1" ? "Sam" : id),
    decidedBy: (id) => (id === "d1" ? base.author : null),
    generatedAt: at("24"),
  });

describe("renderDecisionsMarkdown", () => {
  it("says so when the room has no decisions", () => {
    expect(render([])).toBe("# Decisions: Launch\n\nNo decisions yet.\n");
  });

  it("lists decided newest first, then open ones on one line", () => {
    const items: Item[] = [
      decision(1, { title: "How to\nprice?", status: "decided", chosenOptionId: "a", decidedAt: at("05") }),
      decision(2, { status: "decided", chosenOptionId: "a", decidedAt: at("09") }),
      decision(3, { status: "reopened", reopenedAt: at("10") }),
      { ...base, id: "c1", kind: "check", decisionId: "d1", condition: "churn passes 4%", ownerPersonId: "p1", dueOn: "2027-02-26" },
      { ...base, id: "e1", kind: "evidence", subtype: "claim", body: "Teams asked for it." },
    ];
    const link = { id: "l1", roomId: "r", kind: "supports", fromId: "e1", toId: "d1" } as Link;
    const md = render(items, [link]);
    expect(md).toContain("Generated 2026-12-24 from Rooms.");
    expect(md.indexOf("### D-2")).toBeLessThan(md.indexOf("### D-1 How to price?"));
    expect(md).toContain(
      [
        "### D-1 How to price?",
        "",
        "- Chose: Usage",
        "- When: 2026-12-05",
        "- By: Sam",
        "- Why: Pay per active seat.",
        "- Evidence for: Teams asked for it.",
        "- Options not taken:",
        "  - Flat (cut: Hides heavy teams.)",
        "- Revisit when: churn passes 4% (check on 2027-02-26)",
      ].join("\n"),
    );
    expect(md).toContain("## Open\n\n- D-3 Question 3 (reopened): Usage / Flat (cut)\n");
    expect(render(items, [link])).toBe(md);
  });

  it("prints the reason a person gave, not the option's own title", () => {
    const made = [
      { id: "a", title: "Postgres", summary: "Postgres" },
      { id: "b", title: "SQLite", summary: "SQLite" },
    ];
    const d = decision(1, { status: "decided", chosenOptionId: "a", decidedAt: at("05"), options: made });
    const reason: Item = { ...base, id: "m1", kind: "message", parentId: "d1", body: "We need\nrow locks.", createdAt: at("05") };
    const later: Item = { ...base, id: "m2", kind: "message", parentId: "d1", body: "Any news?", createdAt: at("06") };
    expect(render([d, later, reason])).toContain("- By: Sam\n- Why: We need row locks.\n");
    // No reason given and nothing but the title to go on: no "Why" line.
    expect(render([d, later])).not.toContain("- Why:");
  });

  it("does not let a title open a comment or a tag", () => {
    const md = render([decision(1, { title: "Ship <!-- now" }), decision(2, {})]);
    expect(md).toContain("- D-1 Ship \\<!-- now");
    expect(md).toContain("- D-2 Question 2");
  });
});
