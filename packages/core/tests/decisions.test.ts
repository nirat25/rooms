import { describe, expect, it } from "vitest";
import { decisions, validateItem, type Author, type Link } from "../src";
import { check, decision, T0 } from "./helpers";

const sam: Author = { personId: "p_sam", agentId: null };
const ctx = { actor: sam, at: "2026-12-09T09:00:00.000Z" };

describe("decide", () => {
  it("chooses an option, stamps decidedAt, and produces a valid item", () => {
    const r = decisions.decide(decision(), "o2", ctx);
    expect(r.ok && r.value).toMatchObject({ status: "decided", chosenOptionId: "o2", decidedAt: ctx.at, version: 2 });
    expect(r.ok && validateItem(r.value).ok).toBe(true);
  });
  it("refuses unknown, cut and already-decided cases with readable messages", () => {
    const unknown = decisions.decide(decision(), "zz", ctx);
    expect(!unknown.ok && unknown.errors[0]).toContain("Options: o1, o2");
    const cut = decision({ options: [{ id: "o1", title: "A", summary: "a", cut: { reason: "too slow" } }] });
    const r = decisions.decide(cut, "o1", ctx);
    expect(!r.ok && r.errors[0]).toContain("too slow");
    expect(decisions.decide(decision({ status: "decided", chosenOptionId: "o1", decidedAt: T0 }), "o2", ctx).ok).toBe(false);
  });
});

describe("reopen", () => {
  const decided = decision({ status: "decided", chosenOptionId: "o1", decidedAt: T0 });
  it("moves decided to reopened, clears the choice, and can be decided again", () => {
    const r = decisions.reopenDecision(decided, ctx);
    expect(r.ok && r.value).toMatchObject({ status: "reopened", reopenedAt: ctx.at });
    expect(r.ok && "chosenOptionId" in r.value).toBe(false);
    expect(r.ok && validateItem(r.value).ok).toBe(true);
    const again = r.ok && decisions.decide(r.value, "o2", { actor: sam, at: "2026-12-10T09:00:00.000Z" });
    expect(again && again.ok && again.value.status).toBe("decided");
    expect(again && again.ok && validateItem(again.value).ok).toBe(true);
  });
  it("refuses open and reopened decisions", () => {
    expect(decisions.reopenDecision(decision(), ctx).ok).toBe(false);
    expect(decisions.reopenDecision(decision({ status: "reopened", reopenedAt: T0 }), ctx).ok).toBe(false);
  });
});

describe("cut option", () => {
  it("records the reason and blocks later choice", () => {
    const r = decisions.cutOption(decision(), "o1", "no budget", ctx);
    expect(r.ok && r.value.options[0]?.cut).toEqual({ reason: "no budget" });
    expect(r.ok && decisions.decide(r.value, "o1", ctx).ok).toBe(false);
  });
  it("refuses a missing reason, unknown option, double cut and the chosen option", () => {
    expect(decisions.cutOption(decision(), "o1", "  ", ctx).ok).toBe(false);
    expect(decisions.cutOption(decision(), "zz", "x", ctx).ok).toBe(false);
    const cut = decisions.cutOption(decision(), "o1", "x", ctx);
    expect(cut.ok && decisions.cutOption(cut.value, "o1", "y", ctx).ok).toBe(false);
    expect(decisions.cutOption(decision({ status: "decided", chosenOptionId: "o1", decidedAt: T0 }), "o1", "x", ctx).ok).toBe(false);
  });
});

describe("agreement", () => {
  it("keeps one stance per person, replacing the old one", () => {
    const a = decisions.setAgreement(decision(), "p_dev", "agrees", undefined, ctx);
    const b = a.ok && decisions.setAgreement(a.value, "p_dev", "concern", "cost", ctx);
    const c = b && b.ok && decisions.setAgreement(b.value, "p_ana", "disagrees", undefined, ctx);
    expect(c && c.ok && c.value.agreement).toEqual([
      { personId: "p_dev", stance: "concern", note: "cost" },
      { personId: "p_ana", stance: "disagrees" },
    ]);
    expect(c && c.ok && validateItem(c.value).ok).toBe(true);
  });
});

describe("check result", () => {
  it("posts a result once, signed by the poster", () => {
    const r = decisions.recordCheckResult(check(), { value: "3.1%", met: true }, ctx);
    expect(r.ok && r.value.result).toEqual({ value: "3.1%", met: true, postedBy: sam, at: ctx.at });
    expect(r.ok && validateItem(r.value).ok).toBe(true);
    const twice = r.ok && decisions.recordCheckResult(r.value, { value: "x", met: false }, ctx);
    expect(twice && !twice.ok && twice.code).toBe("conflict");
  });
  it("needs a value", () => {
    expect(decisions.recordCheckResult(check(), { value: " ", met: true }, ctx).ok).toBe(false);
  });
});

describe("stance signature and clearing", () => {
  const devAi: Author = { personId: "p_dev", agentId: "agt_dev" };
  it("records the AI that set a stance for its person, and not when someone else sets it", () => {
    const own = decisions.setAgreement(decision(), "p_dev", "agrees", undefined, { actor: devAi, at: ctx.at });
    expect(own.ok && own.value.agreement).toEqual([{ personId: "p_dev", stance: "agrees", agentId: "agt_dev" }]);
    expect(own.ok && validateItem(own.value).ok).toBe(true);
    const other = decisions.setAgreement(decision(), "p_ana", "agrees", undefined, { actor: devAi, at: ctx.at });
    expect(other.ok && other.value.agreement).toEqual([{ personId: "p_ana", stance: "agrees" }]);
  });
  it("a person replacing the stance drops the old signature", () => {
    const a = decisions.setAgreement(decision(), "p_dev", "agrees", undefined, { actor: devAi, at: ctx.at });
    const b = a.ok && decisions.setAgreement(a.value, "p_dev", "concern", undefined, { actor: { personId: "p_dev", agentId: null }, at: ctx.at });
    expect(b && b.ok && b.value.agreement).toEqual([{ personId: "p_dev", stance: "concern" }]);
  });
  it("clears one person's stance and refuses when there is none", () => {
    const a = decisions.setAgreement(decision(), "p_dev", "agrees", undefined, ctx);
    const b = a.ok && decisions.setAgreement(a.value, "p_ana", "concern", undefined, ctx);
    const c = b && b.ok && decisions.clearAgreement(b.value, "p_dev", ctx);
    expect(c && c.ok && c.value.agreement).toEqual([{ personId: "p_ana", stance: "concern" }]);
    expect(c && c.ok && decisions.clearAgreement(c.value, "p_dev", ctx).ok).toBe(false);
  });
});

describe("reopen request", () => {
  const decided = decision({ status: "decided", chosenOptionId: "o1", decidedAt: T0 });
  const later = "2026-12-08T11:00:00.000Z";
  const link = (by: string, at: string, id = "l1", fromId = "e1"): Link => ({
    id, roomId: "room_1", fromId, toId: "d1", kind: "contradicts", author: { personId: by, agentId: null }, createdAt: at,
  });
  const members = ["p_sam", "p_dev", "p_ana"];

  it("is null for an undecided decision, or a challenge made before the decision", () => {
    expect(decisions.reopenRequest(decision(), [link("p_sam", later)], members)).toBeNull();
    expect(decisions.reopenRequest(decided, [link("p_sam", "2026-12-08T09:00:00.000Z")], members)).toBeNull();
    expect(decisions.reopenRequest(decided, [], members)).toBeNull();
  });
  it("waits on members except the challenger and those who kept it", () => {
    const req = decisions.reopenRequest(decided, [link("p_sam", later)], members)!;
    expect(req).toMatchObject({ open: true, waitingOn: ["p_dev", "p_ana"], challengers: ["p_sam"], evidenceIds: ["e1"] });
    const k = decisions.keepDecision(decided, [link("p_sam", later)], members, { actor: { personId: "p_dev", agentId: "agt_dev" }, at: "2026-12-08T12:00:00.000Z" });
    expect(k.ok && k.value.reopenKept).toEqual([{ personId: "p_dev", agentId: "agt_dev", at: "2026-12-08T12:00:00.000Z" }]);
    expect(k.ok && validateItem(k.value).ok).toBe(true);
    expect(k.ok && decisions.reopenRequest(k.value, [link("p_sam", later)], members)!.waitingOn).toEqual(["p_ana"]);
  });
  it("stops waiting once every member answered", () => {
    const links = [link("p_sam", later)];
    const a = decisions.keepDecision(decided, links, members, { actor: { personId: "p_dev", agentId: null }, at: "2026-12-08T12:00:00.000Z" });
    const b = a.ok && decisions.keepDecision(a.value, links, members, { actor: { personId: "p_ana", agentId: null }, at: "2026-12-08T12:01:00.000Z" });
    const req = b && b.ok && decisions.reopenRequest(b.value, links, members);
    expect(req && req.open).toBe(false);
  });
  it("a newer challenge asks again, and a reopen clears the answers", () => {
    const links = [link("p_sam", later)];
    const a = decisions.keepDecision(decided, links, members, { actor: { personId: "p_dev", agentId: null }, at: "2026-12-08T12:00:00.000Z" });
    const more = [...links, link("p_ana", "2026-12-08T13:00:00.000Z", "l2", "e2")];
    const req = a.ok && decisions.reopenRequest(a.value, more, members)!;
    expect(req && req.waitingOn).toEqual(["p_dev"]);
    const re = a.ok && decisions.reopenDecision(a.value, ctx);
    expect(re && re.ok && re.value.reopenKept).toBeUndefined();
  });
  it("refuses keep without a request, from a non-member, by a challenger, or twice", () => {
    const at = "2026-12-08T12:00:00.000Z";
    expect(decisions.keepDecision(decided, [], members, { actor: { personId: "p_dev", agentId: null }, at }).ok).toBe(false);
    const links = [link("p_sam", later)];
    expect(decisions.keepDecision(decided, links, members, { actor: { personId: "p_eve", agentId: null }, at }).ok).toBe(false);
    expect(decisions.keepDecision(decided, links, members, { actor: { personId: "p_sam", agentId: null }, at }).ok).toBe(false);
    const a = decisions.keepDecision(decided, links, members, { actor: { personId: "p_dev", agentId: null }, at });
    expect(a.ok && decisions.keepDecision(a.value, links, members, { actor: { personId: "p_dev", agentId: null }, at }).ok).toBe(false);
  });
});
