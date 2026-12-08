import { describe, expect, it } from "vitest";
import { DEFAULT_STALE_CLAIM_MS, isStaleClaim, tasks, type Author } from "../src";
import { task, T0 } from "./helpers";

const sam: Author = { personId: "p_sam", agentId: "agt_sam" };
const samWeb: Author = { personId: "p_sam", agentId: null };
const dev: Author = { personId: "p_dev", agentId: "agt_dev" };
const at = (h: number) => new Date(Date.parse(T0) + h * 3_600_000).toISOString();

describe("claim", () => {
  it("moves open to claimed, records who and when, bumps the version", () => {
    const r = tasks.claimTask(task(), { actor: dev, at: at(1) });
    expect(r.ok && r.value).toMatchObject({ status: "claimed", version: 2, updatedAt: at(1), claim: { by: dev, at: at(1) } });
  });
  it("refuses a claimed or done task and names the holder", () => {
    const claimed = task({ status: "claimed", claim: { by: sam, at: T0 } });
    const r = tasks.claimTask(claimed, { actor: dev, at: at(1) });
    expect(!r.ok && r.errors[0]).toContain("already claimed by person p_sam (agent agt_sam)");
    expect(!r.ok && r.code).toBe("conflict");
    expect(tasks.claimTask(task({ status: "done", doneAt: T0 }), { actor: dev, at: at(1) }).ok).toBe(false);
  });
  it("does not change its input", () => {
    const t = task();
    tasks.claimTask(t, { actor: dev, at: at(1) });
    expect(t.status).toBe("open");
    expect(t.version).toBe(1);
  });
});

describe("release", () => {
  const claimed = task({ status: "claimed", claim: { by: sam, at: T0 } });
  it("lets the holder (any of their agents or the web) release", () => {
    for (const actor of [sam, samWeb]) {
      const r = tasks.releaseTask(claimed, { actor, at: at(1) });
      expect(r.ok && r.value.status).toBe("open");
      expect(r.ok && "claim" in r.value).toBe(false);
    }
  });
  it("blocks others until the claim is stale", () => {
    const r = tasks.releaseTask(claimed, { actor: dev, at: at(1) });
    expect(!r.ok && r.code).toBe("forbidden");
    expect(tasks.releaseTask(claimed, { actor: dev, at: at(24 * 3 + 1) }).ok).toBe(true);
    expect(tasks.releaseTask(claimed, { actor: dev, at: at(5), staleAfterMs: 3_600_000 }).ok).toBe(true);
  });
  it("refuses an open task", () => {
    expect(tasks.releaseTask(task(), { actor: sam, at: at(1) }).ok).toBe(false);
  });
});

describe("complete", () => {
  it("lets the claimer finish a claimed task", () => {
    const r = tasks.completeTask(task({ status: "claimed", claim: { by: sam, at: T0 } }), { actor: sam, at: at(2) });
    expect(r.ok && r.value).toMatchObject({ status: "done", doneAt: at(2) });
  });
  it("keeps the claim on a done task so history shows who did it", () => {
    const r = tasks.completeTask(task({ status: "claimed", claim: { by: sam, at: T0 } }), { actor: sam, at: at(2) });
    expect(r.ok && r.value.claim?.by).toEqual(sam);
  });
  it("refuses someone else on a claimed task", () => {
    const r = tasks.completeTask(task({ status: "claimed", claim: { by: sam, at: T0 } }), { actor: dev, at: at(2) });
    expect(!r.ok && r.code).toBe("forbidden");
  });
  it("lets only the creator close an open task", () => {
    expect(tasks.completeTask(task(), { actor: samWeb, at: at(1) }).ok).toBe(true);
    const r = tasks.completeTask(task(), { actor: dev, at: at(1) });
    expect(!r.ok && r.errors[0]).toContain("Claim it first");
  });
  it("refuses a done task", () => {
    expect(tasks.completeTask(task({ status: "done", doneAt: T0 }), { actor: sam, at: at(1) }).ok).toBe(false);
  });
});

describe("reopen", () => {
  it("returns a done task to open and clears claim and doneAt", () => {
    const done = task({ status: "done", doneAt: T0, claim: { by: sam, at: T0 } });
    const r = tasks.reopenTask(done, { actor: dev, at: at(5) });
    expect(r.ok && r.value.status).toBe("open");
    expect(r.ok && "claim" in r.value).toBe(false);
    expect(r.ok && "doneAt" in r.value).toBe(false);
  });
  it("refuses open and claimed tasks", () => {
    expect(tasks.reopenTask(task(), { actor: dev, at: at(1) }).ok).toBe(false);
    expect(tasks.reopenTask(task({ status: "claimed", claim: { by: sam, at: T0 } }), { actor: dev, at: at(1) }).ok).toBe(false);
  });
});

describe("stale claims", () => {
  const claimed = task({ status: "claimed", claim: { by: sam, at: T0 } });
  it("flags a claim older than the age and only then", () => {
    expect(isStaleClaim(claimed, at(24))).toBe(false);
    expect(isStaleClaim(claimed, at(24 * 3 + 1))).toBe(true);
    expect(isStaleClaim(claimed, at(3), 2 * 3_600_000)).toBe(true);
    expect(isStaleClaim(claimed, Date.parse(T0) + DEFAULT_STALE_CLAIM_MS)).toBe(false);
  });
  it("never flags open or done tasks", () => {
    expect(isStaleClaim(task(), at(9999))).toBe(false);
    expect(isStaleClaim(task({ status: "done", doneAt: T0 }), at(9999))).toBe(false);
  });
});
