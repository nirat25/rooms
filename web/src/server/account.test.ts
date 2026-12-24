import { decode, encode } from "next-auth/jwt";
import { describe, expect, it, vi } from "vitest";
import { MemoryStore, createAgent, createReadLink, newId } from "@rooms/core";
import { authOptions } from "./auth/options";
import { deleteAccount, endSessions, revokeReadLinksBy, sessionEnded } from "./account";

const AT = "2026-12-20T10:00:00.000Z";

async function world() {
  const store = new MemoryStore();
  for (const [id, name] of [["per_a", "Ana"], ["per_b", "Ben"]]) {
    await store.putPerson({ id: id!, name: name!, email: `${name!.toLowerCase()}@example.com` });
    await store.setPasswordHash(id!, "hash");
  }
  const team = async (id: string, roles: Record<string, "owner" | "member">) => {
    await store.putTeam({ id, name: id, slug: id.replace("_", "-") });
    await store.putRoom({ id: `rom_${id}`, teamId: id, name: "Plans", slug: "plans", createdAt: AT } as never);
    for (const [personId, role] of Object.entries(roles)) {
      await store.putMembership({ teamId: id, personId, role });
      await store.addRoomMember({ roomId: `rom_${id}`, personId } as never);
    }
  };
  const link = async (teamId: string, personId: string) => {
    const made = await createReadLink({ roomId: `rom_${teamId}`, createdByPersonId: personId, createdAt: AT });
    await store.putReadLink(made.readLink);
  };
  return { store, team, link, ana: (await store.getPerson("per_a"))! };
}

describe("sessions", () => {
  it("end when they signed in before the last password change", async () => {
    const { store } = await world();
    expect(await sessionEnded(store, "per_a", undefined)).toBe(false);
    await endSessions(store, "per_a", new Date(AT));
    expect(await sessionEnded(store, "per_a", undefined)).toBe(true);
    expect(await sessionEnded(store, "per_a", Date.parse(AT) - 1)).toBe(true);
    expect(await sessionEnded(store, "per_a", Date.parse(AT) + 1)).toBe(false);
  });
});

describe("read links", () => {
  it("revokes only this person's links in that team", async () => {
    const { store, team, link } = await world();
    await team("tem_one", { per_a: "member", per_b: "owner" });
    await team("tem_two", { per_a: "owner" });
    await link("tem_one", "per_a");
    await link("tem_one", "per_b");
    await link("tem_two", "per_a");
    await revokeReadLinksBy(store, "tem_one", "per_a", AT);
    const one = await store.listReadLinks("rom_tem_one");
    expect(one.map((l) => [l.createdByPersonId, !!l.revokedAt]).sort()).toEqual([["per_a", true], ["per_b", false]]);
    expect((await store.listReadLinks("rom_tem_two"))[0]!.revokedAt).toBeUndefined();
  });
});

describe("delete account", () => {
  it("changes nothing while the person is the only owner of a team with others", async () => {
    const { store, team, ana } = await world();
    await team("tem_solo", { per_a: "owner" });
    await team("tem_held", { per_a: "owner", per_b: "member" });
    expect(await deleteAccount(store, ana)).toBe("You are the only owner of tem_held. Delete the team or remove the others first.");
    expect(await store.getTeam("tem_solo")).not.toBeNull();
    expect(await store.getPerson("per_a")).toEqual(ana);
  });

  it("deletes solo teams, leaves the others, and anonymises the person", async () => {
    const { store, team, link, ana } = await world();
    await team("tem_solo", { per_a: "owner" });
    await team("tem_kept", { per_a: "member", per_b: "owner" });
    await link("tem_kept", "per_a");
    const agent = await createAgent({ personId: "per_a", teamId: "tem_kept", vendor: "claude", machine: "Ana's Mac", label: "Ana" });
    await store.putAgent(agent.agent);
    await store.putOAuthGrant({ id: newId("grt"), personId: "per_a", teamId: "tem_kept" } as never);
    await store.putTeamInvite({ id: newId("inv"), teamId: "tem_kept", email: ana.email, roomIds: [], invitedByPersonId: "per_b", createdAt: AT, tokenHash: "h" });
    await store.setSetting("room_webhook:rom_tem_solo", "x");

    expect(await deleteAccount(store, ana)).toBeNull();

    expect(await store.getTeam("tem_solo")).toBeNull();
    expect(await store.listMemberships({ personId: "per_a" })).toEqual([]);
    expect(await store.isRoomMember("rom_tem_kept", "per_a")).toBe(false);
    expect((await store.listReadLinks("rom_tem_kept"))[0]!.revokedAt).toBeTruthy();
    expect((await store.listAgents({ personId: "per_a" }))[0]).toMatchObject({ machine: "removed", label: "removed", revokedAt: expect.any(String) });
    expect((await store.listOAuthGrants({ personId: "per_a" }))[0]!.revokedAt).toBeTruthy();
    expect(await store.listTeamInvites({ email: ana.email })).toEqual([]);
    expect(await store.getPersonByEmail(ana.email)).toBeNull();
    expect(await store.getPerson("per_a")).toEqual({ id: "per_a", name: "Deleted account", email: "deleted-per_a@deleted.invalid" });
    expect(await store.getPasswordHash("per_a")).toBe("");
    expect(await sessionEnded(store, "per_a", Date.now() - 1000)).toBe(true);
  });
});

describe("delete account and the admin log", () => {
  it("leaves no name or email of the person, and says they left", async () => {
    const { store, team, ana } = await world();
    await team("tem_shared", { per_a: "member", per_b: "owner" });
    const line = (id: string, actorId: string, actorName: string, detail: Record<string, string>) =>
      store.appendAudit({ id, teamId: "tem_shared", at: AT, actorId, actorName, action: "invite.made", detail });
    await line("aud_1", "per_b", "Ben", { email: "ana@example.com" });
    await line("aud_2", "per_a", "Ana", { email: "kept@example.com" });

    expect(await deleteAccount(store, ana)).toBeNull();

    const log = await store.listAudit("tem_shared");
    expect(JSON.stringify(log)).not.toMatch(/Ana|ana@example\.com/);
    expect(log.find((e) => e.id === "aud_2")).toMatchObject({ actorName: "Deleted account", detail: { email: "kept@example.com" } });
    expect(log.some((e) => e.action === "member.left" && e.actorId === "per_a")).toBe(true);
  });
});

describe("a session refresh", () => {
  it("does not revive a token made before the password change", async () => {
    const { store } = await world();
    const secret = "test-only-secret";
    const jwt = authOptions.callbacks!.jwt!;
    const signedInAt = Date.parse(AT);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(signedInAt);
      const first = await jwt({ token: {}, user: { id: "per_a", signedInAt } } as never);
      const old = await decode({ token: await encode({ token: first, secret }), secret });

      await endSessions(store, "per_a", new Date(signedInAt + 60_000));

      vi.setSystemTime(signedInAt + 120_000);
      const refreshed = await decode({ token: await encode({ token: await jwt({ token: old! } as never), secret }), secret });
      expect(refreshed!.iat as number).toBeGreaterThan((signedInAt + 60_000) / 1000);
      expect(refreshed!.signedInAt).toBe(signedInAt);
      expect(await sessionEnded(store, "per_a", refreshed!.signedInAt as number)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
