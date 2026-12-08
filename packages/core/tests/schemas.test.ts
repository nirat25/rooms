import { describe, expect, it } from "vitest";
import {
  validateAgent,
  validateDraft,
  validateItem,
  validateLink,
  validateMembership,
  validatePerson,
  validateRoom,
  validateTeam,
  itemRef,
} from "../src";
import { check, decision, evidence, message, task, T0 } from "./helpers";

const errorsOf = (r: { ok: boolean; errors?: string[] }) => (r.ok ? [] : (r.errors ?? [])).join(" | ");

describe("items: valid", () => {
  it("accepts a message, with and without recipient and parent", () => {
    expect(validateItem(message()).ok).toBe(true);
    expect(validateItem(message({ to: { personId: "p_dev" } })).ok).toBe(true);
    expect(validateItem(message({ to: { agentId: "agt_dev" }, parentId: "t1" })).ok).toBe(true);
  });
  it("accepts tasks in every status", () => {
    const by = { personId: "p_dev", agentId: null };
    expect(validateItem(task()).ok).toBe(true);
    expect(validateItem(task({ status: "claimed", claim: { by, at: T0 } })).ok).toBe(true);
    expect(validateItem(task({ status: "done", doneAt: T0, claim: { by, at: T0 } })).ok).toBe(true);
    expect(validateItem(task({ status: "done", doneAt: T0 })).ok).toBe(true);
  });
  it("accepts every evidence subtype with an optional quote and source", () => {
    for (const subtype of ["quote", "claim", "assumption", "risk", "question"] as const) {
      expect(validateItem(evidence({ subtype })).ok).toBe(true);
    }
    expect(validateItem(evidence({ quote: "verbatim", source: { label: "Interview 3", url: "https://example.com/i3", quote: "q" } })).ok).toBe(true);
  });
  it("accepts decisions in every status", () => {
    expect(validateItem(decision()).ok).toBe(true);
    expect(validateItem(decision({ status: "decided", chosenOptionId: "o2", decidedAt: T0 })).ok).toBe(true);
    expect(validateItem(decision({ status: "reopened", reopenedAt: T0 })).ok).toBe(true);
    expect(validateItem(decision({ agreement: [{ personId: "p_dev", stance: "concern", note: "price" }] })).ok).toBe(true);
    expect(validateItem(decision({ options: [] })).ok).toBe(true);
  });
  it("accepts a check with and without a result", () => {
    expect(validateItem(check()).ok).toBe(true);
    const postedBy = { personId: "p_dev", agentId: null };
    expect(validateItem(check({ result: { value: "3.1%", met: true, postedBy, at: T0 } })).ok).toBe(true);
  });
});

describe("items: invalid", () => {
  it("rejects bad base fields with readable messages", () => {
    expect(errorsOf(validateItem({ ...message(), id: "" }))).toContain("item.id: must not be empty");
    expect(errorsOf(validateItem({ ...message(), createdAt: "yesterday" }))).toContain("ISO 8601");
    expect(errorsOf(validateItem({ ...message(), version: 0 }))).toContain("item.version");
    expect(errorsOf(validateItem({ ...message(), version: 1.5 }))).toContain("item.version");
    expect(errorsOf(validateItem({ ...message(), author: { personId: "p" } }))).toContain("item.author.agentId");
    expect(errorsOf(validateItem({ ...message(), source: { label: "x", url: "javascript:alert(1)" } }))).toContain("http or https");
  });
  it("rejects an unknown kind and unknown fields", () => {
    expect(validateItem({ ...message(), kind: "poll" }).ok).toBe(false);
    expect(errorsOf(validateItem({ ...message(), mood: "happy" }))).toContain("unknown field(s): mood");
    expect(validateItem(null).ok).toBe(false);
    expect(validateItem("task").ok).toBe(false);
  });
  it("rejects message problems", () => {
    expect(errorsOf(validateItem(message({ body: "   " })))).toContain("item.body: must not be blank");
    expect(errorsOf(validateItem(message({ to: { personId: "a", agentId: "b" } })))).toContain("exactly one of personId or agentId");
    expect(errorsOf(validateItem(message({ to: {} })))).toContain("exactly one of personId or agentId");
    expect(errorsOf(validateItem(message({ parentId: "m1" })))).toContain("its own parent");
  });
  it("rejects task problems", () => {
    expect(errorsOf(validateItem(task({ title: "" })))).toContain("item.title");
    expect(errorsOf(validateItem(task({ number: 0 })))).toContain("item.number");
    expect(errorsOf(validateItem(task({ status: "claimed" })))).toContain("needs a claim");
    expect(errorsOf(validateItem(task({ status: "done" })))).toContain("needs doneAt");
    expect(errorsOf(validateItem(task({ status: "open", claim: { by: { personId: "p", agentId: null }, at: T0 } })))).toContain("open task must not have");
    expect(errorsOf(validateItem(task({ status: "paused" as never })))).toContain("item.status");
  });
  it("rejects evidence problems", () => {
    expect(errorsOf(validateItem(evidence({ subtype: "rumor" as never })))).toContain("item.subtype");
    expect(errorsOf(validateItem(evidence({ body: "" })))).toContain("item.body");
  });
  it("rejects decision problems", () => {
    expect(errorsOf(validateItem(decision({ status: "decided", decidedAt: T0 })))).toContain("needs chosenOptionId");
    expect(errorsOf(validateItem(decision({ status: "decided", chosenOptionId: "zzz", decidedAt: T0 })))).toContain("not one of the options");
    expect(errorsOf(validateItem(decision({ status: "decided", chosenOptionId: "o1" })))).toContain("needs decidedAt");
    expect(
      errorsOf(
        validateItem(
          decision({
            status: "decided", chosenOptionId: "o1", decidedAt: T0,
            options: [{ id: "o1", title: "A", summary: "a", cut: { reason: "no" } }],
          }),
        ),
      ),
    ).toContain("has been cut");
    expect(errorsOf(validateItem(decision({ chosenOptionId: "o1" })))).toContain("must not have chosenOptionId");
    expect(errorsOf(validateItem(decision({ status: "reopened" })))).toContain("needs reopenedAt");
    expect(errorsOf(validateItem(decision({ options: [{ id: "o1", title: "A", summary: "a" }, { id: "o1", title: "B", summary: "b" }] })))).toContain('duplicate option id "o1"');
    expect(errorsOf(validateItem(decision({ options: [{ id: "o1", title: "", summary: "a" }] })))).toContain("options[0].title");
    expect(errorsOf(validateItem(decision({ agreement: [{ personId: "p", stance: "agrees" }, { personId: "p", stance: "concern" }] })))).toContain("only one agreement entry");
    expect(errorsOf(validateItem(decision({ agreement: [{ personId: "p", stance: "maybe" as never }] })))).toContain("agreement[0].stance");
  });
  it("rejects check problems", () => {
    expect(errorsOf(validateItem(check({ dueOn: "15/01/2027" })))).toContain("YYYY-MM-DD");
    expect(errorsOf(validateItem(check({ dueOn: "2027-02-30" })))).toContain("real calendar date");
    expect(errorsOf(validateItem(check({ condition: " " })))).toContain("item.condition");
    expect(errorsOf(validateItem(check({ ownerPersonId: "" })))).toContain("item.ownerPersonId");
    expect(errorsOf(validateItem({ ...check(), decisionId: undefined }))).toContain("item.decisionId");
    expect(errorsOf(validateItem(check({ result: { value: "", met: true, postedBy: { personId: "p", agentId: null }, at: T0 } })))).toContain("item.result.value");
  });
});

describe("links", () => {
  const link = { id: "l1", roomId: "room_1", fromId: "t1", toId: "d1", kind: "implements", author: { personId: "p", agentId: null }, createdAt: T0 };
  it("accepts every link kind", () => {
    for (const kind of ["supports", "contradicts", "implements", "derived_from", "about", "blocks", "checks", "supersedes"]) {
      expect(validateLink({ ...link, kind }).ok).toBe(true);
    }
  });
  it("rejects unknown kinds, self links and missing ends", () => {
    expect(errorsOf(validateLink({ ...link, kind: "likes" }))).toContain("link.kind");
    expect(errorsOf(validateLink({ ...link, toId: "t1" }))).toContain("cannot link to itself");
    expect(errorsOf(validateLink({ ...link, fromId: "" }))).toContain("link.fromId");
  });
});

describe("directory records", () => {
  it("validates teams, people, memberships, rooms and agents", () => {
    expect(validateTeam({ id: "t", name: "Acme", slug: "acme" }).ok).toBe(true);
    expect(errorsOf(validateTeam({ id: "t", name: "Acme", slug: "Acme Inc" }))).toContain("lowercase");
    expect(validatePerson({ id: "p", email: "a@b.co", name: "A" }).ok).toBe(true);
    expect(errorsOf(validatePerson({ id: "p", email: "nope", name: "A" }))).toContain("email");
    expect(validateMembership({ teamId: "t", personId: "p", role: "owner" }).ok).toBe(true);
    expect(errorsOf(validateMembership({ teamId: "t", personId: "p", role: "admin" }))).toContain("membership.role");
    expect(validateRoom({ id: "r", teamId: "t", name: "R", slug: "r" }).ok).toBe(true);
    expect(validateRoom({ id: "r", teamId: "t", name: "R", slug: "r", archivedAt: T0 }).ok).toBe(true);
    expect(errorsOf(validateRoom({ id: "r", teamId: "t", name: "", slug: "r" }))).toContain("room.name");
    const agent = { id: "a", personId: "p", teamId: "t", vendor: "gemini", machine: "mbp", label: "G", tokenHash: "f".repeat(64) };
    expect(validateAgent(agent).ok).toBe(true);
    expect(errorsOf(validateAgent({ ...agent, vendor: "bard" }))).toContain("agent.vendor");
    expect(errorsOf(validateAgent({ ...agent, tokenHash: "secret-token" }))).toContain("SHA-256");
    expect(errorsOf(validateAgent({ ...agent, machine: "" }))).toContain("agent.machine");
  });
});

describe("drafts", () => {
  it("accepts a draft of every kind", () => {
    expect(validateDraft({ kind: "message", body: "hi", to: { personId: "p" } }).ok).toBe(true);
    expect(validateDraft({ kind: "task", title: "Do it" }).ok).toBe(true);
    expect(validateDraft({ kind: "evidence", subtype: "risk", body: "may slip" }).ok).toBe(true);
    expect(validateDraft({ kind: "decision", title: "Pricing", options: [{ title: "A", summary: "a" }] }).ok).toBe(true);
    expect(validateDraft({ kind: "check", decisionId: "d1", condition: "c", ownerPersonId: "p", dueOn: "2027-01-01" }).ok).toBe(true);
  });
  it("tells the agent which kinds exist when kind is missing or wrong", () => {
    expect(errorsOf(validateDraft({ title: "x" }))).toContain("Use one of: message, task, evidence, decision, check");
    expect(errorsOf(validateDraft({ kind: "poll" }))).toContain('"poll" is not valid');
    expect(validateDraft(undefined).ok).toBe(false);
  });
  it("rejects server-controlled fields and bad content per kind", () => {
    expect(errorsOf(validateDraft({ kind: "task", title: "x", status: "done" }))).toContain("unknown field(s): status");
    expect(errorsOf(validateDraft({ kind: "task", title: "x", number: 5 }))).toContain("unknown field(s): number");
    expect(errorsOf(validateDraft({ kind: "task", title: "" }))).toContain("task.title");
    expect(errorsOf(validateDraft({ kind: "message", body: "x", to: { personId: "a", agentId: "b" } }))).toContain("exactly one");
    expect(errorsOf(validateDraft({ kind: "evidence", subtype: "gossip", body: "x" }))).toContain("evidence.subtype");
    expect(errorsOf(validateDraft({ kind: "decision", title: "x", options: [{ id: "a", title: "A", summary: "s" }, { id: "a", title: "B", summary: "s" }] }))).toContain("duplicate option id");
    expect(errorsOf(validateDraft({ kind: "check", decisionId: "d", condition: "c", ownerPersonId: "p", dueOn: "soon" }))).toContain("check.dueOn");
  });
});

describe("itemRef", () => {
  it("formats T-n, D-n and kind:id", () => {
    expect(itemRef(task({ number: 3 }))).toBe("T-3");
    expect(itemRef(decision({ number: 2 }))).toBe("D-2");
    expect(itemRef(message({ id: "m9" }))).toBe("message:m9");
  });
});
