import { describe, expect, it } from "vitest";
import { TOOL_BY_NAME, parseToolInput } from "../src";

type Case = { name: string; args: unknown; error: RegExp };

const R = { room: "launch" };

/** One valid input and several invalid ones per tool. Errors must name the field and say what is wrong. */
const table: Record<string, { valid: unknown[]; invalid: Case[] }> = {
  room_list: {
    valid: [{}],
    invalid: [{ name: "unknown field", args: { room: "x" }, error: /unknown field\(s\): room/ }],
  },
  room_brief: {
    valid: [R, { ...R, focus: "D-1", maxChars: 6000 }],
    invalid: [
      { name: "missing room", args: {}, error: /room: is required/ },
      { name: "maxChars too small", args: { ...R, maxChars: 10 }, error: /maxChars: must be at least 500/ },
      { name: "maxChars not a number", args: { ...R, maxChars: "big" }, error: /maxChars: must be a number/ },
      { name: "unknown field", args: { ...R, focuz: "D-1" }, error: /unknown field\(s\): focuz/ },
    ],
  },
  room_post: {
    valid: [
      { ...R, kind: "task", title: "Draft email" },
      { ...R, kind: "task", title: "Draft email", body: "Details", links: [{ kind: "implements", to: "D-1" }] },
      { ...R, kind: "evidence", subtype: "risk", body: "SLA ends", quote: "ends in March" },
      { ...R, kind: "decision", title: "Ship?", options: [{ title: "Yes", summary: "Now" }, { title: "No", summary: "Later" }] },
      { ...R, kind: "check", decision: "D-1", condition: "Churn < 5%", owner: "dev@acme.test", dueOn: "2027-01-15" },
      { ...R, kind: "check_result", check: "check:chk_1", value: "4%", met: true },
    ],
    invalid: [
      { name: "unknown kind", args: { ...R, kind: "note" }, error: /kind: must be one of: task, evidence, decision, check, check_result/ },
      { name: "task without title", args: { ...R, kind: "task" }, error: /title: is required when kind is "task"/ },
      { name: "evidence without subtype", args: { ...R, kind: "evidence", body: "x" }, error: /subtype: is required when kind is "evidence"/ },
      { name: "bad subtype", args: { ...R, kind: "evidence", subtype: "rumor", body: "x" }, error: /subtype: must be one of: quote, claim/ },
      { name: "one option only", args: { ...R, kind: "decision", title: "T", options: [{ title: "a", summary: "b" }] }, error: /options: a decision needs at least 2 options/ },
      { name: "option missing summary", args: { ...R, kind: "decision", title: "T", options: [{ title: "a", summary: "b" }, { title: "c" }] }, error: /options\[1\]\.summary: is required/ },
      { name: "check missing owner and date", args: { ...R, kind: "check", decision: "D-1", condition: "c" }, error: /owner: is required when kind is "check"; ?dueOn: is required/ },
      { name: "check bad date", args: { ...R, kind: "check", decision: "D-1", condition: "c", owner: "a@b.co", dueOn: "15/01/2027" }, error: /dueOn: must be a date in YYYY-MM-DD/ },
      { name: "check_result met not boolean", args: { ...R, kind: "check_result", check: "x", value: "4%", met: "yes" }, error: /met: must be true or false/ },
      { name: "field of another kind", args: { ...R, kind: "task", title: "T", condition: "c" }, error: /condition: is not used when kind is "task" \(it applies to: check\)/ },
      { name: "bad link kind", args: { ...R, kind: "task", title: "T", links: [{ kind: "likes", to: "D-1" }] }, error: /links\[0\]\.kind: must be one of: supports/ },
      { name: "link without target", args: { ...R, kind: "task", title: "T", links: [{ kind: "supports" }] }, error: /links\[0\]\.to: is required/ },
      { name: "links on a result", args: { ...R, kind: "check_result", check: "x", value: "v", met: true, links: [{ kind: "about", to: "T-1" }] }, error: /links: is not used when kind is "check_result"/ },
      { name: "body wrong type", args: { ...R, kind: "task", title: "T", body: 5 }, error: /body: must be a string/ },
    ],
  },
  room_message: {
    valid: [{ ...R, body: "hi" }, { ...R, body: "hi", to: "dev@acme.test", on: "T-1" }],
    invalid: [
      { name: "missing body", args: R, error: /body: is required/ },
      { name: "to wrong type", args: { ...R, body: "x", to: 4 }, error: /to: must be a string/ },
    ],
  },
  room_inbox: {
    valid: [R, { ...R, limit: 5 }],
    invalid: [
      { name: "limit zero", args: { ...R, limit: 0 }, error: /limit: must be at least 1/ },
      { name: "limit fractional", args: { ...R, limit: 1.5 }, error: /limit: must be a whole number/ },
      { name: "limit too big", args: { ...R, limit: 1000 }, error: /limit: must be at most 100/ },
    ],
  },
  room_task: {
    valid: [{ ...R, task: "T-1", action: "claim" }, { ...R, task: "T-1", action: "done" }],
    invalid: [
      { name: "bad action", args: { ...R, task: "T-1", action: "start" }, error: /action: must be one of: claim, release, done, reopen/ },
      { name: "missing task", args: { ...R, action: "claim" }, error: /task: is required/ },
    ],
  },
  room_link: {
    valid: [{ ...R, from: "T-1", kind: "implements", to: "D-1" }],
    invalid: [
      { name: "bad kind", args: { ...R, from: "T-1", kind: "blocked_by", to: "D-1" }, error: /kind: must be one of: supports, contradicts/ },
      { name: "missing to", args: { ...R, from: "T-1", kind: "about" }, error: /to: is required/ },
    ],
  },
  room_challenge: {
    valid: [{ ...R, target: "D-1", body: "No." }, { ...R, target: "D-1", body: "Risk", subtype: "risk" }],
    invalid: [
      { name: "missing body", args: { ...R, target: "D-1" }, error: /body: is required/ },
      { name: "bad subtype", args: { ...R, target: "D-1", body: "x", subtype: "rant" }, error: /subtype: must be one of/ },
    ],
  },
  room_ask: {
    valid: [{ ...R, question: "Why?" }],
    invalid: [
      { name: "missing question", args: R, error: /question: is required/ },
      { name: "too long", args: { ...R, question: "x".repeat(2001) }, error: /question: is too long \(max 2000 characters\)/ },
    ],
  },
  room_decide: {
    valid: [
      { ...R, decision: "D-1", action: "choose", option: "o1" },
      { ...R, decision: "D-1", action: "agree" },
      { ...R, decision: "D-1", action: "concern", note: "ok if X" },
      { ...R, decision: "D-1", action: "disagree" },
      { ...R, decision: "D-1", action: "cut", option: "o2", reason: "illegal" },
    ],
    invalid: [
      { name: "bad action", args: { ...R, decision: "D-1", action: "pick" }, error: /action: must be one of: choose, agree, concern, disagree, cut/ },
      { name: "choose without option", args: { ...R, decision: "D-1", action: "choose" }, error: /option: is required when action is "choose"/ },
      { name: "cut without reason", args: { ...R, decision: "D-1", action: "cut", option: "o1" }, error: /reason: is required when action is "cut"/ },
      { name: "reason on a stance", args: { ...R, decision: "D-1", action: "agree", reason: "x" }, error: /reason: is only used when action is "cut"/ },
      { name: "note on choose", args: { ...R, decision: "D-1", action: "choose", option: "o1", note: "x" }, error: /note: is only used with agree, concern or disagree/ },
      { name: "option on a stance", args: { ...R, decision: "D-1", action: "agree", option: "o1" }, error: /option: is only used when action is "choose" or "cut"/ },
    ],
  },
  room_reopen: {
    valid: [{ ...R, decision: "D-1", reason: "check failed" }],
    invalid: [{ name: "missing reason", args: { ...R, decision: "D-1" }, error: /reason: is required/ }],
  },
  room_show: {
    valid: [{ ...R, item: "T-1" }],
    invalid: [{ name: "missing item", args: R, error: /item: is required/ }],
  },
};

describe("tool input schemas", () => {
  it("covers every tool", () => {
    expect(Object.keys(table).sort()).toEqual([...TOOL_BY_NAME.keys()].sort());
  });

  for (const [name, cases] of Object.entries(table)) {
    describe(name, () => {
      const tool = TOOL_BY_NAME.get(name)!;
      cases.valid.forEach((args, i) => {
        it(`accepts valid input #${i + 1}`, () => {
          const r = parseToolInput(tool, args);
          expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
        });
      });
      for (const c of cases.invalid) {
        it(`rejects: ${c.name}`, () => {
          const r = parseToolInput(tool, c.args);
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.errors.join("; ")).toMatch(c.error);
        });
      }
    });
  }
});
