import { describe, expect, it } from "vitest";
import {
  MemoryStore,
  authenticateAgentToken,
  authenticateReadLinkToken,
  authorizeItem,
  authorizeRoom,
  canManageTeam,
  canMintAgentToken,
  commands,
  createAgent,
  createReadLink,
  generateToken,
  readLinkedItems,
  revokeAgent,
  revokeReadLink,
  sha256Hex,
  validateAgent,
  type Item,
  type Link,
  type Principal,
  type Store,
} from "../src";
import { seed, type Seed } from "../src/testing/fixtures";

async function setup() {
  const store = new MemoryStore();
  const s = await seed(store);
  return { store, s };
}
const person = (id: string): Principal => ({ type: "person", personId: id });
const agent = (a: Seed["samAgent"]): Principal => ({ type: "agent", agent: a });

describe("tokens", () => {
  it("generates long unique URL-safe tokens and hashes with SHA-256", async () => {
    const a = generateToken("rooms_agent_");
    const b = generateToken("rooms_agent_");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^rooms_agent_[A-Za-z0-9_-]{43}$/);
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("stores only the hash of an agent token", async () => {
    const { agent: a, token } = await createAgent({ personId: "p", teamId: "t", vendor: "codex", machine: "m", label: "L" });
    expect(a.tokenHash).toBe(await sha256Hex(token));
    expect(JSON.stringify(a)).not.toContain(token);
    expect(validateAgent(a).ok).toBe(true);
  });
  it("authenticates a good token, and rejects unknown and revoked ones with the same message", async () => {
    const { store, s } = await setup();
    const ok = await authenticateAgentToken(store, s.tokens.samAgent);
    expect(ok.ok && ok.value.id).toBe("agt_sam");
    const unknown = await authenticateAgentToken(store, "rooms_agent_nope");
    await store.putAgent(revokeAgent(s.devAgent, "2026-12-09T00:00:00.000Z"));
    const revoked = await authenticateAgentToken(store, s.tokens.devAgent);
    expect(unknown.ok).toBe(false);
    expect(revoked.ok).toBe(false);
    if (!unknown.ok && !revoked.ok) expect(unknown.errors).toEqual(revoked.errors);
  });
  it("revoking twice keeps the first time", () => {
    const a = revokeAgent({ id: "a", personId: "p", teamId: "t", vendor: "codex", machine: "m", label: "L", tokenHash: "0".repeat(64) }, "2026-01-01T00:00:00.000Z");
    expect(revokeAgent(a, "2026-02-01T00:00:00.000Z").revokedAt).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("room access for people", () => {
  it("needs both team membership and room membership", async () => {
    const { store, s } = await setup();
    expect((await authorizeRoom(store, person(s.sam.id), s.launch.id, "write")).ok).toBe(true);
    expect((await authorizeRoom(store, person(s.dev.id), s.launch.id, "read")).ok).toBe(true);
    // Ana is in the team but not in the room.
    expect((await authorizeRoom(store, person(s.ana.id), s.launch.id, "read")).ok).toBe(false);
    // Eve is in another team.
    expect((await authorizeRoom(store, person(s.eve.id), s.launch.id, "read")).ok).toBe(false);
    expect((await authorizeRoom(store, person(s.sam.id), s.secret.id, "read")).ok).toBe(false);
  });
  it("a room member who left the team loses access", async () => {
    const { store, s } = await setup();
    await store.addRoomMember({ roomId: s.launch.id, personId: s.eve.id }); // stray room row, no team membership
    expect((await authorizeRoom(store, person(s.eve.id), s.launch.id, "read")).ok).toBe(false);
  });
  it("treats a missing room like a forbidden one", async () => {
    const { store, s } = await setup();
    const missing = await authorizeRoom(store, person(s.sam.id), "no_such_room", "read");
    const forbidden = await authorizeRoom(store, person(s.eve.id), s.launch.id, "read");
    expect(!missing.ok && !forbidden.ok && missing.code).toBe(forbidden.ok ? "" : forbidden.code);
  });
  it("makes archived rooms read-only", async () => {
    const { store, s } = await setup();
    await store.putRoom({ ...s.launch, archivedAt: "2026-12-09T00:00:00.000Z" });
    expect((await authorizeRoom(store, person(s.sam.id), s.launch.id, "read")).ok).toBe(true);
    const w = await authorizeRoom(store, person(s.sam.id), s.launch.id, "write");
    expect(!w.ok && w.errors[0]).toContain("archived");
  });
  it("signs a person's write without an agent", async () => {
    const { store, s } = await setup();
    const g = await authorizeRoom(store, person(s.sam.id), s.launch.id, "write");
    expect(g.ok && g.value.author).toEqual({ personId: s.sam.id, agentId: null });
  });
});

describe("room access for agents", () => {
  it("acts as its person, signed with the agent id", async () => {
    const { store, s } = await setup();
    const g = await authorizeRoom(store, agent(s.samAgent), s.launch.id, "write");
    expect(g.ok && g.value.author).toEqual({ personId: s.sam.id, agentId: "agt_sam" });
  });
  it("cannot go beyond its person's rooms", async () => {
    const { store, s } = await setup();
    expect((await authorizeRoom(store, agent(s.devAgent), s.site.id, "read")).ok).toBe(false); // Dev is not in "site"
    expect((await authorizeRoom(store, agent(s.samAgent), s.secret.id, "read")).ok).toBe(false); // other team
    expect((await authorizeRoom(store, agent(s.eveAgent), s.launch.id, "read")).ok).toBe(false);
  });
  it("cannot be used across teams even if the person is a member of both", async () => {
    const { store, s } = await setup();
    // Sam joins the other team and its room, but the agent token is scoped to the first team.
    await store.putMembership({ teamId: s.otherTeam.id, personId: s.sam.id, role: "member" });
    await store.addRoomMember({ roomId: s.secret.id, personId: s.sam.id });
    expect((await authorizeRoom(store, person(s.sam.id), s.secret.id, "read")).ok).toBe(true);
    const r = await authorizeRoom(store, agent(s.samAgent), s.secret.id, "read");
    expect(!r.ok && r.errors[0]).toContain("different team");
  });
  it("is dead once revoked", async () => {
    const { store, s } = await setup();
    const revoked = revokeAgent(s.samAgent, "2026-12-09T00:00:00.000Z");
    const r = await authorizeRoom(store, agent(revoked), s.launch.id, "read");
    expect(!r.ok && r.errors[0]).toContain("revoked");
  });
  it("loses access when its person is removed from the room", async () => {
    const { store, s } = await setup();
    await store.removeRoomMember(s.launch.id, s.dev.id);
    expect((await authorizeRoom(store, agent(s.devAgent), s.launch.id, "read")).ok).toBe(false);
  });
});

describe("read links", () => {
  it("read exactly one room and never write", async () => {
    const { store, s } = await setup();
    const { readLink, token } = await createReadLink({ roomId: s.launch.id, createdByPersonId: s.sam.id, createdAt: "2026-12-08T10:00:00.000Z" });
    await store.putReadLink(readLink);
    const auth = await authenticateReadLinkToken(store, token);
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;
    const p: Principal = { type: "readlink", link: auth.value };
    const read = await authorizeRoom(store, p, s.launch.id, "read");
    expect(read.ok && read.value.author).toBeNull();
    expect((await authorizeRoom(store, p, s.launch.id, "write")).ok).toBe(false);
    expect((await authorizeRoom(store, p, s.site.id, "read")).ok).toBe(false);
    expect((await authorizeRoom(store, p, s.secret.id, "read")).ok).toBe(false);
  });
  it("can be revoked", async () => {
    const { store, s } = await setup();
    const { readLink, token } = await createReadLink({ roomId: s.launch.id, createdByPersonId: s.sam.id, createdAt: "2026-12-08T10:00:00.000Z" });
    await store.putReadLink(revokeReadLink(readLink, "2026-12-09T00:00:00.000Z"));
    expect((await authenticateReadLinkToken(store, token)).ok).toBe(false);
    expect((await authorizeRoom(store, { type: "readlink", link: revokeReadLink(readLink, "x") }, s.launch.id, "read")).ok).toBe(false);
  });
  it("is not an agent token and vice versa", async () => {
    const { store, s } = await setup();
    expect((await authenticateReadLinkToken(store, s.tokens.samAgent)).ok).toBe(false);
  });
});

describe("items and links never leak across rooms or teams", () => {
  async function twoRoomsWithRogueLink() {
    const { store, s } = await setup();
    const a = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "In launch" });
    const b = await commands.postItem(s.ctx, s.site.id, s.samAuthor, { kind: "task", title: "In site" });
    const c = await commands.postItem(s.ctx, s.secret.id, { personId: s.eve.id, agentId: null }, { kind: "task", title: "In secret" });
    if (!a.ok || !b.ok || !c.ok) throw new Error("setup");
    // A store that wrongly returns cross-room links, to prove the policy layer holds on its own.
    const rogue: Link[] = [
      { id: "r1", roomId: s.launch.id, fromId: a.value.item.id, toId: b.value.item.id, kind: "blocks", author: s.samAuthor, createdAt: a.value.item.createdAt },
      { id: "r2", roomId: s.launch.id, fromId: a.value.item.id, toId: c.value.item.id, kind: "about", author: s.samAuthor, createdAt: a.value.item.createdAt },
    ];
    const leaky: Store = Object.create(store, { linksFor: { value: async () => rogue } });
    return { store: leaky, s, a: a.value.item, b: b.value.item, c: c.value.item };
  }

  it("authorizeItem checks the item's room", async () => {
    const { store, s, a, b, c } = await twoRoomsWithRogueLink();
    expect((await authorizeItem(store, person(s.sam.id), a.id, "read")).ok).toBe(true);
    expect((await authorizeItem(store, person(s.dev.id), b.id, "read")).ok).toBe(false); // Dev is not in "site"
    expect((await authorizeItem(store, person(s.sam.id), c.id, "read")).ok).toBe(false); // other team
    expect((await authorizeItem(store, person(s.sam.id), "ghost", "read")).ok).toBe(false);
  });

  it("readLinkedItems drops items from other rooms even if a link points there", async () => {
    const { store, s, a } = await twoRoomsWithRogueLink();
    const r = await readLinkedItems(store, person(s.sam.id), a.id);
    expect(r.ok && r.value).toEqual([]);
  });

  it("a read link for one room cannot read items of another", async () => {
    const { store, s, a, b } = await twoRoomsWithRogueLink();
    const { readLink } = await createReadLink({ roomId: s.launch.id, createdByPersonId: s.sam.id, createdAt: "2026-12-08T10:00:00.000Z" });
    const p: Principal = { type: "readlink", link: readLink };
    expect((await authorizeItem(store, p, a.id, "read")).ok).toBe(true);
    expect((await authorizeItem(store, p, b.id, "read")).ok).toBe(false);
    expect((await readLinkedItems(store, p, b.id)).ok).toBe(false);
  });

  it("the store refuses to create such a link in the first place", async () => {
    const { s } = await setup();
    const a = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "A" });
    const c = await commands.postItem(s.ctx, s.secret.id, { personId: s.eve.id, agentId: null }, { kind: "task", title: "C" });
    if (!a.ok || !c.ok) throw new Error("setup");
    expect((await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.value.item.id, c.value.item.id, "about")).ok).toBe(false);
  });

  it("returns same-room linked items", async () => {
    const { store, s } = await setup();
    const a = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "A" });
    const b = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "B" });
    if (!a.ok || !b.ok) throw new Error("setup");
    await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.value.item.id, b.value.item.id, "blocks");
    const r = await readLinkedItems(store, person(s.sam.id), a.value.item.id);
    expect(r.ok && r.value.map((i: Item) => i.id)).toEqual([b.value.item.id]);
  });
});

describe("team management", () => {
  it("only owners manage the team", () => {
    expect(canManageTeam({ teamId: "t", personId: "p", role: "owner" }, "t")).toBe(true);
    expect(canManageTeam({ teamId: "t", personId: "p", role: "member" }, "t")).toBe(false);
    expect(canManageTeam({ teamId: "other", personId: "p", role: "owner" }, "t")).toBe(false);
    expect(canManageTeam(null, "t")).toBe(false);
  });
  it("a person mints tokens for themself; owners for others; never across teams", () => {
    const member = { personId: "p1", membership: { teamId: "t", personId: "p1", role: "member" as const } };
    const owner = { personId: "p2", membership: { teamId: "t", personId: "p2", role: "owner" as const } };
    expect(canMintAgentToken(member, "p1", "t")).toBe(true);
    expect(canMintAgentToken(member, "p2", "t")).toBe(false);
    expect(canMintAgentToken(owner, "p1", "t")).toBe(true);
    expect(canMintAgentToken(owner, "p1", "other")).toBe(false);
    expect(canMintAgentToken({ personId: "p3", membership: null }, "p3", "t")).toBe(false);
  });
});
