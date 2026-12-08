import { describe, expect, it } from "vitest";
import { decisions, validateItem, type Author } from "../src";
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
