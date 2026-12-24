import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@rooms/core";
import { seed } from "@rooms/core/testing/fixtures";
import { usageLine } from "../lib/plan-usage";
import { clearTeamPlan, setTeamPlan } from "./plan";
import { inviteLimitProblem, joinLimitProblem, planUsage, roomLimitProblem } from "./plan-limits";

async function setup() {
  const store = new MemoryStore();
  const s = await seed(store);
  const teamId = s.team.id;
  const invite = (email: string) =>
    store.putTeamInvite({ id: `inv_${email}`, teamId, email, roomIds: [], invitedByPersonId: "x", createdAt: new Date().toISOString(), tokenHash: email });
  const people = async () => (await store.listMemberships({ teamId })).length;
  const addMember = async (i: number) => {
    await store.putPerson({ id: `per_extra${i}`, email: `extra${i}@example.com`, name: `Extra ${i}` });
    await store.putMembership({ teamId, personId: `per_extra${i}`, role: "member" });
  };
  const addRoom = (i: number, archivedAt?: string) =>
    store.putRoom({ id: `rom_extra${i}`, teamId, name: `Extra ${i}`, slug: `extra-${i}`, ...(archivedAt ? { archivedAt } : {}) });
  const rooms = async () => (await store.listRooms(teamId)).filter((r) => !r.archivedAt).length;
  return { store, teamId, invite, people, addMember, addRoom, rooms };
}

afterEach(() => vi.unstubAllEnvs());

describe("plan limits", () => {
  it("limits nothing when plans are off", async () => {
    vi.stubEnv("ROOMS_PLANS", "");
    const t = await setup();
    for (let i = 0; i < 6; i++) {
      await t.addRoom(i);
      await t.addMember(i);
    }
    expect(await roomLimitProblem(t.store, t.teamId)).toBeNull();
    expect(await inviteLimitProblem(t.store, t.teamId, ["new@example.com"])).toBeNull();
    expect(await joinLimitProblem(t.store, t.teamId)).toBeNull();
    expect(await planUsage(t.store, t.teamId)).toBeNull();
  });

  it("counts only rooms that are not archived, and the Team plan lifts the limit", async () => {
    vi.stubEnv("ROOMS_PLANS", "1");
    const t = await setup();
    await t.addRoom(99, new Date().toISOString());
    for (let i = 0; (await t.rooms()) < 2; i++) await t.addRoom(i);
    expect(await t.rooms()).toBe(2);
    expect(await roomLimitProblem(t.store, t.teamId)).toBeNull();
    await t.addRoom(50);
    expect(await roomLimitProblem(t.store, t.teamId)).toContain("The Free plan holds 3 rooms.");
    await setTeamPlan(t.store, t.teamId, "team");
    expect(await roomLimitProblem(t.store, t.teamId)).toBeNull();
    await clearTeamPlan(t.store, t.teamId);
    expect(await roomLimitProblem(t.store, t.teamId)).toContain("Free plan");
  });

  it("gives pending invites a place, but not a second one", async () => {
    vi.stubEnv("ROOMS_PLANS", "1");
    const t = await setup();
    for (let i = 0; (await t.people()) < 4; i++) await t.addMember(i);
    expect(await inviteLimitProblem(t.store, t.teamId, ["a@example.com"])).toBeNull();
    expect(await inviteLimitProblem(t.store, t.teamId, ["a@example.com", "b@example.com"])).toContain("holds 5 people");
    await t.invite("a@example.com");
    expect(await inviteLimitProblem(t.store, t.teamId, ["b@example.com"])).toContain("holds 5 people");
    expect(await inviteLimitProblem(t.store, t.teamId, ["a@example.com"])).toBeNull();
  });

  it("stops a join at the member limit, except for someone already in", async () => {
    vi.stubEnv("ROOMS_PLANS", "1");
    const t = await setup();
    for (let i = 0; (await t.people()) < 4; i++) await t.addMember(i);
    expect(await joinLimitProblem(t.store, t.teamId, "per_new")).toBeNull();
    await t.addMember(90);
    expect(await joinLimitProblem(t.store, t.teamId, "per_new")).toContain("holds 5 people");
    expect(await joinLimitProblem(t.store, t.teamId, "per_extra90")).toBeNull();
  });

  it("writes the usage line", () => {
    const base = { id: "free", name: "Free", people: 3, peopleLimit: 5, rooms: 2, roomLimit: 3 } as const;
    expect(usageLine(base)).toBe("Free plan · 3 of 5 people · 2 of 3 rooms");
    expect(usageLine({ ...base, id: "team", name: "Team", peopleLimit: 50, rooms: 1, roomLimit: null })).toBe("Team plan · 3 of 50 people · 1 room");
  });
});
