import { describe, expect, it } from "vitest";
import { auditSentence, auditText, type AuditAction } from "./audit-line";

const line = (action: string, detail: Record<string, string> = {}) => ({ at: new Date(2026, 11, 24, 14, 2).toISOString(), actorName: "Sam Owner", action, detail });

describe("admin log lines", () => {
  it("has a sentence for every action", () => {
    const cases: [AuditAction, Record<string, string>, string][] = [
      ["invite.made", { email: "alex@example.com" }, "made an invite link for alex@example.com"],
      ["invite.cancelled", { email: "alex@example.com" }, "cancelled the invite for alex@example.com"],
      ["member.joined", {}, "joined the team"],
      ["readlink.created", {}, "created a read link for a room"],
      ["webhook.set", {}, "set the chat hook for a room"],
      ["member.removed", { person: "Alex (alex@example.com)" }, "removed Alex (alex@example.com) from the team"],
      ["member.left", {}, "left the team"],
      ["reset.made", { person: "Alex" }, "made a password reset link for Alex"],
      ["token.created", { label: "claude-code on mbp" }, "created the agent token claude-code on mbp"],
      ["token.revoked", { label: "claude-code on mbp" }, "revoked the agent token claude-code on mbp"],
      ["readlink.created", { room: "Launch" }, "created a read link for the room Launch"],
      ["readlink.revoked", { room: "Launch" }, "revoked a read link for the room Launch"],
      ["webhook.set", { room: "Launch" }, "set the chat hook for the room Launch"],
      ["webhook.cleared", { room: "Launch" }, "removed the chat hook from the room Launch"],
      ["team.exported", {}, "downloaded the team's data"],
    ];
    for (const [action, detail, want] of cases) expect(auditSentence(line(action, detail))).toBe(`Sam Owner ${want}`);
  });

  it("puts the time first", () => {
    expect(auditText(line("invite.made", { email: "alex@example.com" }))).toBe("24 Dec, 14:02 · Sam Owner made an invite link for alex@example.com");
  });
});
