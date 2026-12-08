import { describe, expect, it } from "vitest";
import {
  authorize,
  capabilitiesForRole,
  normalizeUsername,
  sessionIdentity,
  validateAccount,
} from "../../src/persistence/index";
import type { RoomRole } from "../../src/persistence/index";

const allRoomCapabilities = [
  "room.read", "agent.ask", "comment.create", "comment.reply", "verdict.set_self",
  "comment.resolve", "comment.reopen", "room.edit", "version.create", "version.regenerate",
  "source.lock", "agent.export", "version.publish", "member.manage", "room.archive",
  "ownership.transfer", "outcome.read", "risk.disposition_manage", "decision.outcome_manage",
] as const;

describe("identity and capability contracts", () => {
  const expected: Readonly<Record<RoomRole, readonly string[]>> = {
    viewer: ["room.read", "agent.ask", "outcome.read"],
    commenter: ["room.read", "agent.ask", "comment.create", "comment.reply", "verdict.set_self", "comment.resolve", "comment.reopen", "outcome.read"],
    collaborator: ["room.read", "agent.ask", "comment.create", "comment.reply", "verdict.set_self", "comment.resolve", "comment.reopen", "room.edit", "version.create", "version.regenerate", "source.lock", "agent.export", "outcome.read", "risk.disposition_manage"],
    owner: ["room.read", "agent.ask", "comment.create", "comment.reply", "verdict.set_self", "comment.resolve", "comment.reopen", "room.edit", "version.create", "version.regenerate", "source.lock", "agent.export", "version.publish", "member.manage", "room.archive", "ownership.transfer", "outcome.read", "risk.disposition_manage", "decision.outcome_manage"],
  };

  for (const role of Object.keys(expected) as RoomRole[]) {
    it(`${role} has exactly the documented capabilities`, () => {
      expect(capabilitiesForRole(role)).toEqual(expected[role]);
      for (const capability of allRoomCapabilities) {
        const allowed = expected[role].includes(capability);
        const result = authorize({ accountId: "a1" }, { documentId: "d1", roomRole: role }, capability, { threadAuthorAccountId: "a1" });
        expect(result).toBe(allowed);
      }
    });
  }

  it("lets commenters resolve only their own thread, while higher roles can resolve any", () => {
    const subject = { accountId: "a1" };
    expect(authorize(subject, { roomRole: "commenter" }, "comment.resolve", { threadAuthorAccountId: "a1" })).toBe(true);
    expect(authorize(subject, { roomRole: "commenter" }, "comment.resolve", { threadAuthorAccountId: "a2" })).toBe(false);
    expect(authorize(subject, { roomRole: "collaborator" }, "comment.reopen", { threadAuthorAccountId: "a2" })).toBe(true);
  });

  it("fails closed for unknown roles, missing identity, and workspace membership that is not owner", () => {
    expect(capabilitiesForRole("admin")).toEqual([]);
    expect(authorize({ accountId: "a1" }, { roomRole: "admin" }, "room.read")).toBe(false);
    expect(authorize({ accountId: "" }, { roomRole: "owner" }, "room.read")).toBe(false);
    expect(authorize({ accountId: "a1" }, { workspaceRole: "member" }, "workspace.create_document", { workspaceOwnerAccountId: "a1" })).toBe(false);
    expect(authorize({ accountId: "a1" }, { workspaceRole: "owner" }, "workspace.create_document", { workspaceOwnerAccountId: "a1" })).toBe(true);
  });

  it("normalizes usernames independently from immutable account IDs and exposes only safe session fields", () => {
    expect(normalizeUsername("  Nirat ")).toBe("nirat");
    expect(normalizeUsername("Ｎｉｒａｔ")).toBe("nirat");
    expect(normalizeUsername(" ")).toBeNull();
    expect(sessionIdentity({ id: "account-uuid", username: "Nirat" })).toEqual({ accountId: "account-uuid", username: "Nirat" });
    expect(validateAccount({
      id: "11111111-1111-4111-8111-111111111111", username: "Nirat", normalizedUsername: "nirat",
      passwordHash: "hash", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
    })).toBe(true);
    expect(validateAccount({
      id: "mutable-name", username: "Nirat", normalizedUsername: "nirat",
      passwordHash: "hash", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
    })).toBe(false);
  });
});
