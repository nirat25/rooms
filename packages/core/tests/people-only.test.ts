import { describe, expect, it } from "vitest";
import { MemoryStore, ROOM_NOT_FOUND, aiEnabled, evaluateRoomAccess, isHiddenFrom, validateRoom, type Principal, type Room } from "../src";
import { seed } from "../src/testing/fixtures";

const room: Room = { id: "r1", teamId: "team_1", name: "Leads", slug: "leads", peopleOnly: true };

describe("room identity fields", () => {
  it("are optional, bounded strings", () => {
    const base = { id: "r1", teamId: "team_1", name: "A", slug: "a" };
    expect(validateRoom(base).ok).toBe(true);
    expect(validateRoom({ ...base, icon: "rocket", plate: "/rooms/plates/stone.jpg" }).ok).toBe(true);
    expect(validateRoom({ ...base, icon: "x".repeat(33) }).ok).toBe(false);
    expect(validateRoom({ ...base, plate: "x".repeat(201) }).ok).toBe(false);
    expect(validateRoom({ ...base, icon: 3 }).ok).toBe(false);
  });
});

describe("people-only flag", () => {
  it("is an optional boolean on the room schema", () => {
    expect(validateRoom(room).ok).toBe(true);
    const { peopleOnly: _p, ...old } = room;
    expect(validateRoom(old).ok).toBe(true);
    expect(validateRoom({ ...room, peopleOnly: "yes" }).ok).toBe(false);
  });

  it("hides the room from agents and read links, never from people, with the missing-room message", async () => {
    const s = await seed(new MemoryStore());
    const membership = { teamId: "team_1", personId: s.sam.id, role: "owner" as const };
    const facts = { room, membership, isRoomMember: true };
    const agent: Principal = { type: "agent", agent: s.samAgent };
    const link: Principal = {
      type: "readlink",
      link: { id: "l", roomId: "r1", tokenHash: "a".repeat(64), createdByPersonId: s.sam.id, createdAt: "2026-12-09T10:00:00.000Z" },
    };
    const person: Principal = { type: "person", personId: s.sam.id };
    for (const p of [agent, link]) {
      expect(isHiddenFrom(room, p)).toBe(true);
      for (const action of ["read", "write"] as const) {
        expect(evaluateRoomAccess(p, action, facts)).toEqual({ ok: false, code: "forbidden", errors: [ROOM_NOT_FOUND] });
      }
    }
    expect(isHiddenFrom(room, person)).toBe(false);
    expect(evaluateRoomAccess(person, "write", facts).ok).toBe(true);
    expect(aiEnabled(room)).toBe(false);
    expect(aiEnabled({})).toBe(true);
  });
});
