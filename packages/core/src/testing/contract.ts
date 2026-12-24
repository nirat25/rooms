/**
 * Store contract suite. Every adapter (memory, SQLite, Postgres) runs it:
 *
 *   import { runStoreContract } from "@rooms/core/testing";
 *   runStoreContract("sqlite", async () => openSqliteStore(":memory:"));
 *
 * `makeStore` must return a fresh, empty store each call.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as commands from "../commands";
import * as decisionsRules from "../decisions";
import { replay } from "../events";
import { aiEnabled, authorizeItem, authorizeRoom, isPeopleOnly, issueReadLink, readLinkedItems, setPeopleOnly, visibleRooms, type Principal } from "../permissions";
import { decisionLog } from "../decision-log";
import { createReadLink, sha256Hex } from "../tokens";
import type { Author, DecisionItem, Item, Room, TaskItem } from "../schemas";
import type { Store } from "../store";
import { StoreError, isStoreError } from "../store";
import { seed, type Seed } from "./fixtures";

export function runStoreContract(name: string, makeStore: () => Store | Promise<Store>): void {
  describe(`Store contract: ${name}`, () => {
    const open: Store[] = [];
    afterEach(async () => {
      while (open.length) await open.pop()!.close?.();
    });

    async function fresh(): Promise<{ store: Store; s: Seed }> {
      const store = await makeStore();
      open.push(store);
      return { store, s: await seed(store) };
    }

    async function postTask(s: Seed, title = "A task", roomId = "room_launch") {
      const r = await commands.postItem(s.ctx, roomId, s.samAuthor, { kind: "task", title });
      if (!r.ok) throw new Error(r.errors.join("; "));
      return r.value.item as TaskItem;
    }

    describe("directory", () => {
      it("stores and reads teams, people, memberships, rooms, agents and read links", async () => {
        const { store, s } = await fresh();
        expect(await store.getTeam(s.team.id)).toEqual(s.team);
        expect(await store.getTeamBySlug("acme")).toEqual(s.team);
        expect(await store.getPerson(s.sam.id)).toEqual(s.sam);
        expect(await store.getPersonByEmail("SAM@acme.test")).toEqual(s.sam);
        expect(await store.getMembership(s.team.id, s.sam.id)).toEqual({ teamId: s.team.id, personId: s.sam.id, role: "owner" });
        expect((await store.listMemberships({ teamId: s.team.id })).map((m) => m.personId).sort()).toEqual(["p_ana", "p_dev", "p_sam"]);
        expect((await store.listMemberships({ personId: s.eve.id })).length).toBe(1);
        expect(await store.getRoom(s.launch.id)).toEqual(s.launch);
        expect(await store.getRoomBySlug(s.team.id, "launch")).toEqual(s.launch);
        expect((await store.listRooms(s.team.id)).map((r) => r.id).sort()).toEqual(["room_launch", "room_site"]);
        expect(await store.getAgent(s.samAgent.id)).toEqual(s.samAgent);
        expect(await store.getAgentByTokenHash(s.samAgent.tokenHash)).toEqual(s.samAgent);
        expect(await store.getAgentByTokenHash("0".repeat(64))).toBeNull();
        expect((await store.listAgents({ teamId: s.team.id })).map((a) => a.id).sort()).toEqual(["agt_dev", "agt_sam"]);
        expect((await store.listAgents({ personId: s.dev.id })).map((a) => a.id)).toEqual(["agt_dev"]);

        const link = { id: "rdl_1", roomId: s.launch.id, tokenHash: "a".repeat(64), createdByPersonId: s.sam.id, createdAt: "2026-12-08T10:00:00.000Z" };
        await store.putReadLink(link);
        expect(await store.getReadLinkByTokenHash("a".repeat(64))).toEqual(link);
        await store.putReadLink({ ...link, revokedAt: "2026-12-09T10:00:00.000Z" });
        expect((await store.listReadLinks(s.launch.id))[0]?.revokedAt).toBe("2026-12-09T10:00:00.000Z");
      });

      it("returns null for unknown ids", async () => {
        const { store } = await fresh();
        expect(await store.getTeam("nope")).toBeNull();
        expect(await store.getPerson("nope")).toBeNull();
        expect(await store.getRoom("nope")).toBeNull();
        expect(await store.getItem("nope")).toBeNull();
        expect(await store.getAgent("nope")).toBeNull();
      });

      it("enforces unique team slug, person email (case-insensitive) and room slug per team", async () => {
        const { store, s } = await fresh();
        await expect(store.putTeam({ id: "team_x", name: "Dup", slug: "acme" })).rejects.toBeInstanceOf(StoreError);
        await expect(store.putPerson({ id: "p_x", email: "SAM@acme.test", name: "Dup" })).rejects.toBeInstanceOf(StoreError);
        await expect(store.putRoom({ id: "room_x", teamId: s.team.id, name: "Dup", slug: "launch" })).rejects.toBeInstanceOf(StoreError);
        // same slug in another team is fine, and re-putting the same id is an update
        await store.putRoom({ id: "room_y", teamId: s.otherTeam.id, name: "Launch", slug: "launch" });
        await store.putRoom({ ...s.launch, name: "Launch renamed" });
        expect((await store.getRoom(s.launch.id))?.name).toBe("Launch renamed");
      });

      it("stores a password hash per person, apart from the Person record", async () => {
        const { store, s } = await fresh();
        expect(await store.getPasswordHash(s.sam.id)).toBeNull();
        await store.setPasswordHash(s.sam.id, "hash-one");
        await store.setPasswordHash(s.sam.id, "hash-two");
        expect(await store.getPasswordHash(s.sam.id)).toBe("hash-two");
        expect(await store.getPerson(s.sam.id)).toEqual(s.sam);
        await expect(store.setPasswordHash("nope", "x")).rejects.toBeInstanceOf(StoreError);
      });

      it("throws errors that isStoreError recognises by code", async () => {
        const { store } = await fresh();
        const e = await store.putTeam({ id: "team_x", name: "Dup", slug: "acme" }).catch((x: unknown) => x);
        expect(isStoreError(e)).toBe(true);
        expect(isStoreError(e, "unique")).toBe(true);
        expect(isStoreError(e, "not_found")).toBe(false);
        expect(isStoreError(new Error("other"))).toBe(false);
        // a copy from another module instance (same name and code) still counts
        expect(isStoreError(Object.assign(new Error("x"), { name: "StoreError", code: "unique" }), "unique")).toBe(true);
      });

      it("removes one team membership and leaves the others", async () => {
        const { store, s } = await fresh();
        await store.removeMembership(s.team.id, s.dev.id);
        expect(await store.getMembership(s.team.id, s.dev.id)).toBeNull();
        expect((await store.listMemberships({ teamId: s.team.id })).map((m) => m.personId).sort()).toEqual(["p_ana", "p_sam"]);
        expect((await store.listMemberships({ personId: s.eve.id })).length).toBe(1);
        await store.removeMembership(s.team.id, s.dev.id); // removing twice is not an error
      });

      it("adds and removes room members", async () => {
        const { store, s } = await fresh();
        expect(await store.isRoomMember(s.launch.id, s.dev.id)).toBe(true);
        expect(await store.isRoomMember(s.launch.id, s.ana.id)).toBe(false);
        await store.addRoomMember({ roomId: s.launch.id, personId: s.ana.id });
        expect(await store.isRoomMember(s.launch.id, s.ana.id)).toBe(true);
        await store.removeRoomMember(s.launch.id, s.ana.id);
        expect(await store.isRoomMember(s.launch.id, s.ana.id)).toBe(false);
        expect((await store.listRoomMembers(s.launch.id)).map((m) => m.personId).sort()).toEqual(["p_dev", "p_sam"]);
      });
    });

    describe("commit", () => {
      it("stores a new item and appends one event with seq 1, then 2", async () => {
        const { store, s } = await fresh();
        const t1 = await postTask(s, "First");
        expect(await store.getItem(t1.id)).toEqual(t1);
        const t2 = await postTask(s, "Second");
        expect(t1.version).toBe(1);
        const events = await store.timeline({ roomId: s.launch.id });
        expect(events.map((e) => e.seq)).toEqual([1, 2]);
        expect(events.map((e) => e.type)).toEqual(["task.created", "task.created"]);
        expect(events[1]?.payload.items[0]?.id).toBe(t2.id);
        expect((await store.listItems(s.launch.id)).map((i) => i.id)).toEqual([t1.id, t2.id]);
      });

      it("numbers events per room, independently", async () => {
        const { store, s } = await fresh();
        await postTask(s, "A", "room_launch");
        await postTask(s, "B", "room_launch");
        await postTask(s, "C", "room_site");
        expect((await store.timeline({ roomId: "room_site" })).map((e) => e.seq)).toEqual([1]);
        expect((await store.timeline({ roomId: "room_launch" })).map((e) => e.seq)).toEqual([1, 2]);
      });

      it("rejects a commit to a missing room", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const r = await store.commit({ roomId: "nope", type: "task.created", author: s.samAuthor, at: t.createdAt, create: [{ ...t, id: "x", roomId: "nope" }] });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.code).toBe("not_found");
      });

      it("rejects duplicate ids, wrong room, wrong initial version and invalid items", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const base = { roomId: s.launch.id, type: "task.created" as const, author: s.samAuthor, at: t.createdAt };

        const dup = await store.commit({ ...base, create: [t] });
        expect(!dup.ok && dup.code).toBe("exists");

        const wrongRoom = await store.commit({ ...base, create: [{ ...t, id: "n1", roomId: s.site.id }] });
        expect(!wrongRoom.ok && wrongRoom.code).toBe("invalid");

        const wrongVersion = await store.commit({ ...base, create: [{ ...t, id: "n2", version: 2 }] });
        expect(!wrongVersion.ok && wrongVersion.code).toBe("invalid");

        const bad = await store.commit({ ...base, create: [{ ...t, id: "n3", title: "  " }] });
        expect(bad.ok).toBe(false);
        if (!bad.ok) expect(bad.errors.join(" ")).toContain("title");

        expect((await store.timeline({ roomId: s.launch.id })).length).toBe(1);
      });

      it("updates an item when the expected version matches and bumps the version", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const r = await commands.claimTask(s.ctx, t.id, s.devAuthor);
        expect(r.ok).toBe(true);
        const stored = (await store.getItem(t.id)) as TaskItem;
        expect(stored.version).toBe(2);
        expect(stored.status).toBe("claimed");
        const last = (await store.timeline({ roomId: s.launch.id, order: "desc", limit: 1 }))[0];
        expect(last?.type).toBe("task.claimed");
      });

      it("rejects a stale update with code conflict and changes nothing", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        await commands.claimTask(s.ctx, t.id, s.samAuthor);
        const before = await store.timeline({ roomId: s.launch.id });
        const stale: Item = { ...t, version: 2, status: "claimed", claim: { by: s.devAuthor, at: "2026-12-08T11:00:00.000Z" }, updatedAt: "2026-12-08T11:00:00.000Z" };
        const r = await store.commit({ roomId: s.launch.id, type: "task.claimed", author: s.devAuthor, at: "2026-12-08T11:00:00.000Z", update: [{ item: stale, expectedVersion: 1 }] });
        expect(!r.ok && r.code).toBe("conflict");
        expect(((await store.getItem(t.id)) as TaskItem).claim?.by.personId).toBe(s.sam.id);
        expect((await store.timeline({ roomId: s.launch.id })).length).toBe(before.length);
      });

      it("rejects an update that skips versions or changes kind or author", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const mk = (item: Item) => store.commit({ roomId: s.launch.id, type: "task.claimed", author: s.samAuthor, at: t.updatedAt, update: [{ item, expectedVersion: 1 }] });
        expect((await mk({ ...t, version: 5 })).ok).toBe(false);
        expect((await mk({ ...t, version: 2, author: { personId: s.dev.id, agentId: null } })).ok).toBe(false);
        expect((await mk({ id: t.id, roomId: t.roomId, author: t.author, createdAt: t.createdAt, updatedAt: t.updatedAt, version: 2, kind: "message", body: "now a message" })).ok).toBe(false);
        expect((await store.getItem(t.id))?.version).toBe(1);
      });

      it("is all-or-nothing: a failed update leaves the other changes in the commit unapplied", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        await commands.claimTask(s.ctx, t.id, s.samAuthor); // now version 2
        const other = await postTask(s, "Other");
        const newTask: Item = { ...other, id: "brand_new", number: 99 };
        const stale: Item = { ...t, version: 2 };
        const events = (await store.timeline({ roomId: s.launch.id })).length;
        const r = await store.commit({
          roomId: s.launch.id, type: "task.claimed", author: s.samAuthor, at: t.updatedAt,
          create: [newTask], update: [{ item: stale, expectedVersion: 1 }],
        });
        expect(r.ok).toBe(false);
        expect(await store.getItem("brand_new")).toBeNull();
        expect((await store.timeline({ roomId: s.launch.id })).length).toBe(events);
      });

      it("returns copies: changing a returned item does not change the store", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s, "Original");
        const got = (await store.getItem(t.id)) as TaskItem;
        got.title = "Mutated";
        expect(((await store.getItem(t.id)) as TaskItem).title).toBe("Original");
      });
    });

    describe("links", () => {
      it("creates links and finds them from either end", async () => {
        const { store, s } = await fresh();
        const task = await postTask(s, "Page");
        const dec = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "decision", title: "Pricing", options: [{ title: "A", summary: "a" }] });
        if (!dec.ok) throw new Error("decision");
        const l = await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, task.id, dec.value.item.id, "implements");
        expect(l.ok).toBe(true);
        expect((await store.linksFor(task.id)).length).toBe(1);
        expect((await store.linksFor(dec.value.item.id))[0]?.kind).toBe("implements");
        expect((await store.listLinks(s.launch.id)).length).toBe(1);
        expect((await store.timeline({ roomId: s.launch.id, kinds: ["link"] })).map((e) => e.type)).toEqual(["link.created"]);
      });

      it("never lets a link cross rooms", async () => {
        const { store, s } = await fresh();
        const a = await postTask(s, "In launch", s.launch.id);
        const b = await postTask(s, "In site", s.site.id);
        const r = await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.id, b.id, "blocks");
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.errors.join(" ")).toContain("cross rooms");
        const r2 = await commands.linkItems(s.ctx, s.site.id, s.samAuthor, a.id, b.id, "blocks");
        expect(r2.ok).toBe(false);
        expect((await store.linksFor(a.id)).length).toBe(0);
      });

      it("rejects missing ends, self links and duplicates", async () => {
        const { s } = await fresh();
        const a = await postTask(s, "A");
        const b = await postTask(s, "B");
        expect((await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.id, "ghost", "blocks")).ok).toBe(false);
        expect((await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.id, a.id, "blocks")).ok).toBe(false);
        expect((await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.id, b.id, "blocks")).ok).toBe(true);
        const dup = await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, a.id, b.id, "blocks");
        expect(!dup.ok && dup.code).toBe("exists");
      });
    });

    describe("timeline", () => {
      it("supports afterSeq, limit, kinds, authorPersonId and descending order", async () => {
        const { store, s } = await fresh();
        await postTask(s, "T"); // 1 sam task
        await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "message", body: "hi" }); // 2 dev message
        await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "evidence", subtype: "claim", body: "c" }); // 3 dev evidence
        await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "message", body: "yo" }); // 4 sam message

        const seqs = async (q: Omit<Parameters<Store["timeline"]>[0], "roomId">) =>
          (await store.timeline({ roomId: s.launch.id, ...q })).map((e) => e.seq);

        expect(await seqs({})).toEqual([1, 2, 3, 4]);
        expect(await seqs({ afterSeq: 2 })).toEqual([3, 4]);
        expect(await seqs({ limit: 2 })).toEqual([1, 2]);
        expect(await seqs({ afterSeq: 1, limit: 2 })).toEqual([2, 3]);
        expect(await seqs({ kinds: ["message"] })).toEqual([2, 4]);
        expect(await seqs({ kinds: ["task", "evidence"] })).toEqual([1, 3]);
        expect(await seqs({ authorPersonId: s.dev.id })).toEqual([2, 3]);
        expect(await seqs({ authorPersonId: s.dev.id, kinds: ["message"] })).toEqual([2]);
        expect(await seqs({ order: "desc", limit: 2 })).toEqual([4, 3]);
        expect(await seqs({ afterSeq: 4 })).toEqual([]);
        expect((await store.timeline({ roomId: s.site.id })).length).toBe(0);
      });
    });

    describe("inbox", () => {
      it("returns messages to the person, to their agents, and replies in threads they started", async () => {
        const { store, s } = await fresh();
        const post = async (author: Seed["samAuthor"], draft: object) => {
          const r = await commands.postItem(s.ctx, s.launch.id, author, draft);
          if (!r.ok) throw new Error(r.errors.join("; "));
          return r.value.item;
        };
        const direct = await post(s.devAuthor, { kind: "message", body: "to sam", to: { personId: s.sam.id } });
        const toAgent = await post(s.devAuthor, { kind: "message", body: "to sam's agent", to: { agentId: s.samAgent.id } });
        await post(s.samAuthor, { kind: "message", body: "to dev", to: { personId: s.dev.id } });
        const root = await post(s.samAuthor, { kind: "task", title: "Sam's task" });
        const reply = await post(s.devAuthor, { kind: "message", body: "question on your task", parentId: root.id });
        const nested = await post(s.devAuthor, { kind: "message", body: "more", parentId: reply.id });
        const own = await post(s.samAuthor, { kind: "message", body: "my own reply", parentId: root.id });
        await post(s.devAuthor, { kind: "message", body: "unrelated broadcast" });

        const samInbox = (await store.inbox({ roomId: s.launch.id, personId: s.sam.id })).map((m) => m.id);
        expect(samInbox).toEqual([direct.id, toAgent.id, reply.id, nested.id]);
        expect(samInbox).not.toContain(own.id);

        const devInbox = (await store.inbox({ roomId: s.launch.id, personId: s.dev.id })).map((m) => m.body);
        // Sam's reply sits in a thread Sam started, so it is not in Dev's inbox.
        expect(devInbox).toEqual(["to dev"]);
      });

      it("is per room and has no read state: asking twice gives the same answer", async () => {
        const { store, s } = await fresh();
        await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "message", body: "hello", to: { personId: s.sam.id } });
        const a = await store.inbox({ roomId: s.launch.id, personId: s.sam.id });
        const b = await store.inbox({ roomId: s.launch.id, personId: s.sam.id });
        expect(a).toEqual(b);
        expect(a.length).toBe(1);
        expect((await store.inbox({ roomId: s.site.id, personId: s.sam.id })).length).toBe(0);
        expect(JSON.stringify(a)).not.toMatch(/\bread|seen\b/i);
      });
    });

    describe("numbers", () => {
      it("gives per-room, per-kind sequential numbers", async () => {
        const { store, s } = await fresh();
        expect(await store.nextNumber(s.launch.id, "task")).toBe(1);
        expect(await store.nextNumber(s.launch.id, "task")).toBe(2);
        expect(await store.nextNumber(s.launch.id, "decision")).toBe(1);
        expect(await store.nextNumber(s.site.id, "task")).toBe(1);
      });

      it("never hands the same number to concurrent callers", async () => {
        const { store, s } = await fresh();
        const nums = await Promise.all(Array.from({ length: 20 }, () => store.nextNumber(s.launch.id, "task")));
        expect(new Set(nums).size).toBe(20);
        expect(Math.min(...nums)).toBe(1);
        expect(Math.max(...nums)).toBe(20);
      });

      it("numbers tasks T-1, T-2 and decisions D-1 through postItem", async () => {
        const { s } = await fresh();
        const t1 = await postTask(s);
        const t2 = await postTask(s);
        const d = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "decision", title: "D", options: [] });
        expect([t1.number, t2.number]).toEqual([1, 2]);
        expect(d.ok && d.value.item.kind === "decision" && d.value.item.number).toBe(1);
      });

      it("posts an item and its links in one commit, or writes nothing", async () => {
        const { store, s } = await fresh();
        const target = await postTask(s);
        const before = (await store.timeline({ roomId: s.launch.id })).length;
        const r = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "Linked" }, { links: [{ kind: "blocks", toId: target.id }] });
        expect(r.ok).toBe(true);
        expect((await store.timeline({ roomId: s.launch.id })).length).toBe(before + 1);
        expect((await store.linksFor(target.id)).some((l) => l.kind === "blocks")).toBe(true);
        const bad = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "Orphan" }, { links: [{ kind: "blocks", toId: "missing" }] });
        expect(bad.ok).toBe(false);
        expect((await store.timeline({ roomId: s.launch.id })).length).toBe(before + 1);
      });
    });

    describe("claims", () => {
      it("two concurrent claims give exactly one winner", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const [a, b] = await Promise.all([
          commands.claimTask(s.ctx, t.id, s.samAuthor),
          commands.claimTask(s.ctx, t.id, s.devAuthor),
        ]);
        expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
        const loser = a.ok ? b : a;
        expect(loser.ok).toBe(false);
        const winner = a.ok ? s.samAuthor : s.devAuthor;
        const stored = (await store.getItem(t.id)) as TaskItem;
        expect(stored.status).toBe("claimed");
        expect(stored.claim?.by).toEqual(winner);
        expect(stored.version).toBe(2);
        const claimEvents = (await store.timeline({ roomId: s.launch.id })).filter((e) => e.type === "task.claimed");
        expect(claimEvents.length).toBe(1);
      });

      it("many concurrent claims still give exactly one winner", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const actors = Array.from({ length: 12 }, (_, i) => ({ personId: i % 2 ? s.sam.id : s.dev.id, agentId: `agt_${i}` }));
        const results = await Promise.all(actors.map((a) => commands.claimTask(s.ctx, t.id, a)));
        expect(results.filter((r) => r.ok).length).toBe(1);
        expect(((await store.getItem(t.id)) as TaskItem).version).toBe(2);
      });

      it("a stale compare-and-set loses even when computed from an old read", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        // Both read version 1 first, then both try to commit.
        const next = (who: Seed["samAuthor"]): Item => ({ ...t, version: 2, status: "claimed", claim: { by: who, at: "2026-12-08T12:00:00.000Z" }, updatedAt: "2026-12-08T12:00:00.000Z" });
        const commit = (who: Seed["samAuthor"]) =>
          store.commit({ roomId: s.launch.id, type: "task.claimed", author: who, at: "2026-12-08T12:00:00.000Z", update: [{ item: next(who), expectedVersion: 1 }] });
        const rs = await Promise.all([commit(s.samAuthor), commit(s.devAuthor)]);
        expect(rs.filter((r) => r.ok).length).toBe(1);
        expect(rs.find((r) => !r.ok && r.code === "conflict")).toBeTruthy();
        expect((await store.getItem(t.id))?.version).toBe(2);
      });
    });

    describe("replay", () => {
      it("rebuilding from the event log equals the stored state", async () => {
        const { store, s } = await fresh();
        const task = await postTask(s, "Page");
        await commands.claimTask(s.ctx, task.id, s.devAuthor);
        await commands.completeTask(s.ctx, task.id, s.devAuthor);
        await commands.reopenTask(s.ctx, task.id, s.samAuthor);
        const dec = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
          kind: "decision", title: "Pricing", options: [{ title: "A", summary: "a" }, { title: "B", summary: "b" }],
        });
        if (!dec.ok) throw new Error("decision");
        await commands.cutOption(s.ctx, dec.value.item.id, s.samAuthor, "o2", "too expensive");
        await commands.setAgreement(s.ctx, dec.value.item.id, s.devAuthor, "agrees", "fine");
        await commands.decide(s.ctx, dec.value.item.id, s.samAuthor, "o1");
        await commands.reopenDecision(s.ctx, dec.value.item.id, s.samAuthor);
        await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "message", body: "hello", to: { personId: s.sam.id } });
        await commands.linkItems(s.ctx, s.launch.id, s.samAuthor, task.id, dec.value.item.id, "implements");

        const events = await store.timeline({ roomId: s.launch.id, limit: 1000 });
        expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
        const state = replay(events);
        const items = await store.listItems(s.launch.id);
        expect([...state.items.values()].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...items].sort((a, b) => a.id.localeCompare(b.id)));
        expect([...state.links.values()]).toEqual(await store.listLinks(s.launch.id));
      });

      it("every write is exactly one event; a failed write adds none", async () => {
        const { store, s } = await fresh();
        const t = await postTask(s);
        const count = async () => (await store.timeline({ roomId: s.launch.id, limit: 1000 })).length;
        expect(await count()).toBe(1);
        await commands.claimTask(s.ctx, t.id, s.samAuthor);
        expect(await count()).toBe(2);
        const fail = await commands.claimTask(s.ctx, t.id, s.devAuthor);
        expect(fail.ok).toBe(false);
        expect(await count()).toBe(2);
      });
    });

    describe("room identity", () => {
      it("round-trips a room with and without icon and plate", async () => {
        const { store, s } = await fresh();
        const plain: Room = { id: "room_plain", teamId: s.team.id, name: "Plain", slug: "plain" };
        const styled: Room = { id: "room_styled", teamId: s.team.id, name: "Styled", slug: "styled", icon: "rocket", plate: "/rooms/plates/stone.jpg" };
        await store.putRoom(plain);
        await store.putRoom(styled);
        expect(await store.getRoom(plain.id)).toEqual(plain);
        expect((await store.getRoom(plain.id))?.icon).toBeUndefined();
        expect(await store.getRoom(styled.id)).toEqual(styled);
        await store.putRoom({ ...styled, icon: "leaf" });
        expect((await store.getRoom(styled.id))?.icon).toBe("leaf");
        expect((await store.getRoom(styled.id))?.plate).toBe(styled.plate);
      });
    });

    describe("people-only rooms", () => {
      async function withLeads() {
        const f = await fresh();
        const leads: Room = { id: "room_leads", teamId: f.s.team.id, name: "Leads", slug: "leads", peopleOnly: true };
        await f.store.putRoom(leads);
        await f.store.addRoomMember({ roomId: leads.id, personId: f.s.sam.id });
        await f.store.addRoomMember({ roomId: leads.id, personId: f.s.dev.id });
        return { ...f, leads };
      }

      it("stores the flag, and rooms without it read as not people-only", async () => {
        const { store, s, leads } = await withLeads();
        expect(await store.getRoom(leads.id)).toEqual(leads);
        expect((await store.getRoom(leads.id))?.peopleOnly).toBe(true);
        expect((await store.getRoom(s.launch.id))?.peopleOnly).toBeUndefined();
        expect(isPeopleOnly((await store.getRoom(s.launch.id))!)).toBe(false);
        await store.putRoom({ ...leads, peopleOnly: undefined } as Room);
        expect(isPeopleOnly((await store.getRoom(leads.id))!)).toBe(false);
      });

      it("an agent resolves a people-only room exactly like a missing room; its person still can", async () => {
        const { store, s, leads } = await withLeads();
        const asAgent = { type: "agent", agent: s.samAgent } as const;
        const hidden = await authorizeRoom(store, asAgent, leads.id, "read");
        const missing = await authorizeRoom(store, asAgent, "room_nope", "read");
        expect(hidden).toEqual(missing);
        expect(hidden.ok).toBe(false);
        expect((await authorizeRoom(store, asAgent, leads.id, "write")).ok).toBe(false);
        expect((await authorizeRoom(store, { type: "person", personId: s.sam.id }, leads.id, "write")).ok).toBe(true);
        const item = await commands.postItem(s.ctx, leads.id, { personId: s.sam.id, agentId: null }, { kind: "task", title: "Call Acme" });
        if (!item.ok) throw new Error("post");
        expect((await authorizeItem(store, asAgent, item.value.item.id, "read")).ok).toBe(false);
        expect((await readLinkedItems(store, asAgent, item.value.item.id)).ok).toBe(false);
      });

      it("a read link cannot be issued for a people-only room, and one that exists stops working when the flag is set", async () => {
        const { store, s, leads } = await withLeads();
        const me: Principal = { type: "person", personId: s.sam.id };
        const refused = await issueReadLink(store, me, leads.id, "2026-12-09T10:00:00.000Z");
        expect(refused.ok).toBe(false);
        expect((await store.listReadLinks(leads.id)).length).toBe(0);

        const made = await issueReadLink(store, me, s.launch.id, "2026-12-09T10:00:00.000Z");
        if (!made.ok) throw new Error("link");
        await store.putReadLink(made.value.readLink);
        const principal = { type: "readlink", link: made.value.readLink } as const;
        expect((await authorizeRoom(store, principal, s.launch.id, "read")).ok).toBe(true);

        const flagged = await setPeopleOnly(store, s.launch.id, true, "2026-12-09T11:00:00.000Z");
        expect(flagged.ok && flagged.value.peopleOnly).toBe(true);
        const stored = (await store.listReadLinks(s.launch.id))[0]!;
        expect(stored.revokedAt).toBe("2026-12-09T11:00:00.000Z");
        expect((await authorizeRoom(store, { type: "readlink", link: { ...stored, revokedAt: undefined } }, s.launch.id, "read")).ok).toBe(false);
        expect((await issueReadLink(store, me, s.launch.id, "2026-12-09T12:00:00.000Z")).ok).toBe(false);
        const off = await setPeopleOnly(store, s.launch.id, false, "2026-12-09T13:00:00.000Z");
        expect(off.ok && off.value.peopleOnly).toBeUndefined();
        expect((await issueReadLink(store, me, s.launch.id, "2026-12-09T14:00:00.000Z")).ok).toBe(true);
      });

      it("visibleRooms and aiEnabled follow the flag", async () => {
        const { store, s, leads } = await withLeads();
        const rooms = await store.listRooms(s.team.id);
        expect(visibleRooms(rooms, { type: "agent", agent: s.samAgent }).map((r) => r.slug).sort()).toEqual(["launch", "site"]);
        expect(visibleRooms(rooms, { type: "person", personId: s.sam.id }).map((r) => r.slug).sort()).toEqual(["launch", "leads", "site"]);
        expect(aiEnabled(leads)).toBe(false);
        expect(aiEnabled(s.launch)).toBe(true);
      });
    });

    describe("stances and reopen requests", () => {
      async function decidedDecision(s: Seed) {
        const r = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
          kind: "decision", title: "Pricing", options: [{ title: "A", summary: "a" }, { title: "B", summary: "b" }],
        });
        if (!r.ok) throw new Error(r.errors.join("; "));
        const d = await commands.decide(s.ctx, r.value.item.id, s.samAuthor, "o1");
        if (!d.ok) throw new Error(d.errors.join("; "));
        return d.value.item;
      }
      const challenge = async (s: Seed, decisionId: string, by: Author) => {
        const ev = await commands.postItem(s.ctx, s.launch.id, by, { kind: "evidence", subtype: "risk", body: "Churn is up" });
        if (!ev.ok) throw new Error(ev.errors.join("; "));
        const l = await commands.linkItems(s.ctx, s.launch.id, by, ev.value.item.id, decisionId, "contradicts");
        if (!l.ok) throw new Error(l.errors.join("; "));
      };

      it("keeps the AI's signature on a stance set for a person, and clears a stance", async () => {
        const { store, s } = await fresh();
        const dec = await decidedDecision(s);
        const r = await commands.setAgreement(s.ctx, dec.id, s.devAuthor, "agrees");
        expect(r.ok && (r.value.item as DecisionItem).agreement).toEqual([{ personId: s.dev.id, stance: "agrees", agentId: s.devAgent.id }]);
        const stored = (await store.getItem(dec.id)) as DecisionItem;
        expect(stored.agreement[0]?.agentId).toBe(s.devAgent.id);
        const cleared = await commands.clearAgreement(s.ctx, dec.id, s.devAuthor);
        expect(cleared.ok && (cleared.value.item as DecisionItem).agreement).toEqual([]);
        expect(cleared.ok && cleared.value.event.type).toBe("decision.agreement_cleared");
        expect((await commands.clearAgreement(s.ctx, dec.id, s.devAuthor)).ok).toBe(false);
      });

      it("records a keep answer in the log, and a replay equals the stored state", async () => {
        const { store, s } = await fresh();
        const dec = await decidedDecision(s);
        await challenge(s, dec.id, s.samAuthor);
        const kept = await commands.keepDecision(s.ctx, dec.id, s.devAuthor);
        expect(kept.ok && kept.value.event.type).toBe("decision.reopen_kept");
        const stored = (await store.getItem(dec.id)) as DecisionItem;
        expect(stored.reopenKept).toEqual([expect.objectContaining({ personId: s.dev.id, agentId: s.devAgent.id })]);
        const events = await store.timeline({ roomId: s.launch.id, limit: 1000 });
        expect(replay(events).items.get(dec.id)).toEqual(stored);
        // Reopening clears the answers.
        await commands.reopenDecision(s.ctx, dec.id, s.devAuthor);
        expect(((await store.getItem(dec.id)) as DecisionItem).reopenKept).toBeUndefined();
      });

      it("refuses a keep answer when nothing was challenged, from a non-member, or twice", async () => {
        const { s } = await fresh();
        const dec = await decidedDecision(s);
        expect((await commands.keepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(false);
        await challenge(s, dec.id, s.samAuthor);
        expect((await commands.keepDecision(s.ctx, dec.id, { personId: s.ana.id, agentId: null })).ok).toBe(false);
        expect((await commands.keepDecision(s.ctx, dec.id, s.samAuthor)).ok).toBe(false); // the challenger
        expect((await commands.keepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(true);
        expect((await commands.keepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(false);
      });

    it("removes only your own keep while the request stands, and a replay equals the stored state", async () => {
      const { store, s } = await fresh();
      const dec = await decidedDecision(s);
      expect((await commands.unkeepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(false); // no request yet
      await challenge(s, dec.id, s.samAuthor);
      expect((await commands.unkeepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(false); // nothing kept yet
      await commands.keepDecision(s.ctx, dec.id, s.devAuthor);
      expect((await commands.unkeepDecision(s.ctx, dec.id, s.samAuthor)).ok).toBe(false); // not their keep
      const undone = await commands.unkeepDecision(s.ctx, dec.id, s.devAuthor);
      expect(undone.ok && undone.value.event.type).toBe("decision.reopen_keep_undone");
      const stored = (await store.getItem(dec.id)) as DecisionItem;
      expect(stored.reopenKept).toBeUndefined();
      expect(decisionsRules.reopenRequest(stored, await store.listLinks(s.launch.id), [s.sam.id, s.dev.id])?.waitingOn).toEqual([s.dev.id]);
      const events = await store.timeline({ roomId: s.launch.id, limit: 1000 });
      expect(replay(events).items.get(dec.id)).toEqual(stored);
      // They can keep again, and once a reopen clears the request there is nothing to take back.
      expect((await commands.keepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(true);
      await commands.reopenDecision(s.ctx, dec.id, s.devAuthor);
      expect((await commands.unkeepDecision(s.ctx, dec.id, s.devAuthor)).ok).toBe(false);
    });
    });

    describe("decision log", () => {
      async function decisionIn(s: Seed, roomId: string, author: Author, title: string, opts: { decide?: Author } = {}) {
        const r = await commands.postItem(s.ctx, roomId, author, { kind: "decision", title, options: [{ title: "A", summary: "a" }, { title: "B", summary: "b" }] });
        if (!r.ok) throw new Error(r.errors.join("; "));
        if (opts.decide) {
          const d = await commands.decide(s.ctx, r.value.item.id, opts.decide, "o1");
          if (!d.ok) throw new Error(d.errors.join("; "));
        }
        return r.value.item as DecisionItem;
      }

      async function world() {
        const f = await fresh();
        const { store, s } = f;
        const leads: Room = { id: "room_leads", teamId: s.team.id, name: "Leads", slug: "leads", peopleOnly: true };
        await store.putRoom(leads);
        await store.addRoomMember({ roomId: leads.id, personId: s.sam.id });
        await store.addRoomMember({ roomId: leads.id, personId: s.dev.id });
        const sam = { type: "person", personId: s.sam.id } as const;
        return { ...f, leads, sam };
      }

      it("lists decisions across the person's rooms with status, decider and next revisit, newest change first", async () => {
        const { store, s, leads, sam } = await world();
        const d1 = await decisionIn(s, s.launch.id, s.samAuthor, "Pricing", { decide: s.devAuthor });
        const d2 = await decisionIn(s, s.site.id, s.samAuthor, "Hosting");
        const d3 = await decisionIn(s, leads.id, s.samAuthor, "Hire a lead", { decide: s.samAuthor });
        await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "check", decisionId: d1.id, condition: "Churn under 5%", ownerPersonId: s.dev.id, dueOn: "2027-03-01" });
        await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "check", decisionId: d1.id, condition: "Check signups", ownerPersonId: s.sam.id, dueOn: "2027-01-15" });

        const r = await decisionLog(store, sam);
        if (!r.ok) throw new Error(r.errors.join("; "));
        expect(r.value.map((e) => e.title)).toEqual(["Hire a lead", "Hosting", "Pricing"]); // newest change first
        const pricing = r.value.find((e) => e.decisionId === d1.id)!;
        expect(pricing).toMatchObject({
          ref: "D-1",
          status: "decided",
          decidedBy: s.devAuthor,
          chosenOption: { id: "o1", title: "A" },
          room: { slug: "launch", name: "Launch", archived: false },
          nextRevisit: { condition: "Check signups", dueOn: "2027-01-15", ownerPersonId: s.sam.id },
        });
        expect(r.value.find((e) => e.decisionId === d2.id)).toMatchObject({ status: "open", decidedBy: null, decidedAt: null, chosenOption: null, nextRevisit: null });
        expect(r.value.find((e) => e.decisionId === d3.id)?.room.slug).toBe("leads");
      });

      it("reports reopened, rethink proposed, and the latest decider; a posted result clears the revisit", async () => {
        const { store, s, sam } = await world();
        const d = await decisionIn(s, s.launch.id, s.samAuthor, "Pricing", { decide: s.samAuthor });
        const check = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "check", decisionId: d.id, condition: "Churn", ownerPersonId: s.sam.id, dueOn: "2027-02-01" });
        if (!check.ok) throw new Error("check");
        const log = async () => {
          const r = await decisionLog(store, sam);
          if (!r.ok) throw new Error("log");
          return r.value.find((e) => e.decisionId === d.id)!;
        };
        expect((await log()).status).toBe("decided");

        const ev = await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "evidence", subtype: "claim", body: "Churn is 12%" });
        if (!ev.ok) throw new Error("ev");
        await commands.linkItems(s.ctx, s.launch.id, s.devAuthor, ev.value.item.id, d.id, "contradicts");
        expect(await log()).toMatchObject({ status: "rethink proposed", raisedBy: s.devAuthor, proposedBy: s.samAuthor });

        await commands.reopenDecision(s.ctx, d.id, s.samAuthor);
        expect((await log())).toMatchObject({ status: "reopened", decidedBy: null });
        await commands.decide(s.ctx, d.id, s.devAuthor, "o2");
        expect((await log())).toMatchObject({ status: "decided", decidedBy: s.devAuthor }); // the old challenge predates this new decision
      });

      it("marks what waits on the acting person, and stops reporting a rethink once every member answered keep", async () => {
        const { store, s, leads } = await world();
        const open = await decisionIn(s, s.launch.id, s.samAuthor, "Open one");
        const settled = await decisionIn(s, s.launch.id, s.samAuthor, "Settled one", { decide: s.samAuthor });
        const inLeads = await decisionIn(s, leads.id, s.samAuthor, "Leads open");
        const asSam = { type: "person", personId: s.sam.id } as const;
        const asDev = { type: "person", personId: s.dev.id } as const;
        const row = async (p: typeof asSam, id: string) => {
          const r = await decisionLog(store, p);
          if (!r.ok) throw new Error("log");
          return r.value.find((e) => e.decisionId === id)!;
        };
        expect((await row(asSam, open.id)).waitingOnYou).toBe(true);
        expect((await row(asSam, settled.id)).waitingOnYou).toBe(false);
        expect((await row(asSam, inLeads.id)).waitingOnYou).toBe(true); // other rooms count too
        await commands.setAgreement(s.ctx, open.id, s.samAuthor, "agrees");
        expect((await row(asSam, open.id)).waitingOnYou).toBe(false);
        expect((await row(asDev, open.id)).waitingOnYou).toBe(true);

        const ev = await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "evidence", subtype: "claim", body: "New facts" });
        if (!ev.ok) throw new Error("ev");
        await commands.linkItems(s.ctx, s.launch.id, s.devAuthor, ev.value.item.id, settled.id, "contradicts");
        expect(await row(asSam, settled.id)).toMatchObject({ status: "rethink proposed", waitingOnYou: true, raisedBy: s.devAuthor });
        expect(await row(asDev, settled.id)).toMatchObject({ status: "rethink proposed", waitingOnYou: false });
        const kept = await commands.keepDecision(s.ctx, settled.id, s.samAuthor);
        if (!kept.ok) throw new Error(kept.errors.join("; "));
        expect(await row(asSam, settled.id)).toMatchObject({ status: "decided", waitingOnYou: false, raisedBy: null });
      });

      it("never includes rooms the person is not a member of, or other teams", async () => {
        const { store, s, leads } = await world();
        await decisionIn(s, s.launch.id, s.samAuthor, "Launch call");
        await decisionIn(s, s.site.id, s.samAuthor, "Site call");
        await decisionIn(s, leads.id, s.samAuthor, "Leads call");
        await store.addRoomMember({ roomId: s.secret.id, personId: s.eve.id });
        await decisionIn(s, s.secret.id, { personId: s.eve.id, agentId: null }, "Other team call");

        const slugs = async (personId: string) => {
          const r = await decisionLog(store, { type: "person", personId });
          if (!r.ok) throw new Error("log");
          return r.value.map((e) => e.room.slug).sort();
        };
        expect(await slugs(s.sam.id)).toEqual(["launch", "leads", "site"]);
        expect(await slugs(s.dev.id)).toEqual(["launch", "leads"]); // not in site
        expect(await slugs(s.ana.id)).toEqual(["site"]); // not in launch or leads
        expect(await slugs(s.eve.id)).toEqual(["secret"]);
        expect(await slugs("p_nobody")).toEqual([]);
        // Removing a person from a room removes its decisions from their log at once.
        await store.removeRoomMember(s.site.id, s.ana.id);
        expect(await slugs(s.ana.id)).toEqual([]);
      });

      it("excludes people-only rooms for agent tokens, and nothing else", async () => {
        const { store, s, leads } = await world();
        await decisionIn(s, s.launch.id, s.samAuthor, "Launch call");
        await decisionIn(s, leads.id, s.samAuthor, "Leads call");
        const asAgent = await decisionLog(store, { type: "agent", agent: s.samAgent });
        if (!asAgent.ok) throw new Error("log");
        expect(asAgent.value.map((e) => e.title)).toEqual(["Launch call"]);
        expect(JSON.stringify(asAgent.value)).not.toMatch(/leads|Leads/);
        const asPerson = await decisionLog(store, { type: "person", personId: s.sam.id });
        if (!asPerson.ok) throw new Error("log");
        expect(asPerson.value.map((e) => e.title).sort()).toEqual(["Launch call", "Leads call"]);
      });

      it("refuses read links and revoked agents, and honours status, room and limit filters", async () => {
        const { store, s, sam } = await world();
        const rl = await createReadLink({ roomId: s.launch.id, createdByPersonId: s.sam.id, createdAt: "2026-12-09T10:00:00.000Z" });
        expect((await decisionLog(store, { type: "readlink", link: rl.readLink })).ok).toBe(false);
        expect((await decisionLog(store, { type: "agent", agent: { ...s.samAgent, revokedAt: "2026-12-09T10:00:00.000Z" } })).ok).toBe(false);

        await decisionIn(s, s.launch.id, s.samAuthor, "One", { decide: s.samAuthor });
        await decisionIn(s, s.launch.id, s.samAuthor, "Two");
        await decisionIn(s, s.site.id, s.samAuthor, "Three");
        const titles = async (o: Parameters<typeof decisionLog>[2]) => {
          const r = await decisionLog(store, sam, o);
          if (!r.ok) throw new Error("log");
          return r.value.map((e) => e.title);
        };
        expect(await titles({ statuses: ["decided"] })).toEqual(["One"]);
        expect((await titles({ roomId: s.site.id }))).toEqual(["Three"]);
        expect((await titles({ limit: 2 })).length).toBe(2);
      });
    });

    describe("oauth records", () => {
      const T = "2026-12-08T10:00:00.000Z";
      it("stores clients, grants, codes and tokens; spent flags flip once", async () => {
        const { store, s } = await fresh();
        const client = { id: "oc_1", name: "App", redirectUris: ["https://app.test/cb"], method: "dcr" as const, createdAt: T };
        await store.putOAuthClient(client);
        expect(await store.getOAuthClient("oc_1")).toEqual(client);
        expect(await store.getOAuthClient("nope")).toBeNull();

        const grant = { id: "og_1", clientId: "oc_1", personId: s.sam.id, teamId: s.team.id, agentId: s.samAgent.id, resource: "https://r.test/api/mcp", scope: "rooms", createdAt: T };
        await store.putOAuthGrant(grant);
        expect(await store.getOAuthGrant("og_1")).toEqual(grant);
        await store.putOAuthGrant({ ...grant, revokedAt: T });
        expect((await store.getOAuthGrant("og_1"))?.revokedAt).toBe(T);
        expect((await store.listOAuthGrants({ personId: s.sam.id })).length).toBe(1);
        expect((await store.listOAuthGrants({ personId: s.sam.id, teamId: "other" })).length).toBe(0);

        const code = { hash: "c".repeat(64), clientId: "oc_1", redirectUri: "https://app.test/cb", codeChallenge: "x".repeat(43), resource: grant.resource, personId: s.sam.id, teamId: s.team.id, scope: "rooms", grantId: "og_1", expiresAt: "2026-12-08T10:01:00.000Z" };
        await store.putAuthCode(code);
        expect(await store.getAuthCode(code.hash)).toEqual(code);
        expect(await store.markAuthCodeUsed(code.hash, T)).toBe(true);
        expect(await store.markAuthCodeUsed(code.hash, T)).toBe(false);
        expect((await store.getAuthCode(code.hash))?.usedAt).toBe(T);
        expect(await store.markAuthCodeUsed("0".repeat(64), T)).toBe(false);

        const tok = { hash: "d".repeat(64), kind: "refresh" as const, grantId: "og_1", expiresAt: "2027-01-08T10:00:00.000Z" };
        await store.putOAuthToken(tok);
        expect(await store.getOAuthToken(tok.hash)).toEqual(tok);
        const results = await Promise.all([store.markOAuthTokenUsed(tok.hash, T), store.markOAuthTokenUsed(tok.hash, T), store.markOAuthTokenUsed(tok.hash, T)]);
        expect(results.filter(Boolean).length).toBe(1);
        expect((await store.getOAuthToken(tok.hash))?.usedAt).toBe(T);
      });

      it("waitlist stores each email once, even under races", async () => {
        const { store } = await fresh();
        expect(await store.countWaitlist()).toBe(0);
        expect(await store.addWaitlistEmail("a@example.test", T)).toBe("added");
        expect(await store.addWaitlistEmail("a@example.test", T)).toBe("exists");
        const results = await Promise.all([1, 2, 3].map(() => store.addWaitlistEmail("b@example.test", T)));
        expect(results.filter((r) => r === "added").length).toBe(1);
        expect(await store.countWaitlist()).toBe(2);
      });

      it("team invites upsert, list by team or email, and delete; settings round-trip", async () => {
        const { store, s } = await fresh();
        expect(await store.getSetting("signup_invite_only")).toBeNull();
        await store.setSetting("signup_invite_only", "1");
        expect(await store.getSetting("signup_invite_only")).toBe("1");
        await store.setSetting("signup_invite_only", "0");
        expect(await store.getSetting("signup_invite_only")).toBe("0");

        const inv1 = {
          id: "inv_1",
          teamId: s.team.id,
          email: "New.Person@Acme.test",
          roomIds: [s.launch.id],
          invitedByPersonId: s.sam.id,
          createdAt: T,
          tokenHash: await sha256Hex("first-invite-secret"),
        };
        await store.putTeamInvite(inv1);
        expect(await store.listTeamInvites({ teamId: s.team.id })).toEqual([{ ...inv1, email: "new.person@acme.test" }]);
        expect(await store.listTeamInvites({ email: "new.person@acme.test" })).toHaveLength(1);
        expect(await store.listTeamInvites({ teamId: s.otherTeam.id })).toEqual([]);

        const updated = { ...inv1, roomIds: [s.launch.id, s.site.id], tokenHash: await sha256Hex("second-invite-secret") };
        await store.putTeamInvite(updated);
        expect((await store.listTeamInvites({ teamId: s.team.id }))[0]!.roomIds).toEqual([s.launch.id, s.site.id]);
        const byEmail = await store.listTeamInvites({ email: "new.person@acme.test" });
        expect(byEmail.map((i) => i.tokenHash)).toEqual([updated.tokenHash]);

        await store.deleteTeamInvite(s.team.id, "NEW.PERSON@ACME.TEST");
        expect(await store.listTeamInvites({ teamId: s.team.id })).toEqual([]);
      });

      it("touchAgent sets lastUsedAt only, and never un-revokes", async () => {
        const { store, s } = await fresh();
        await store.touchAgent(s.samAgent.id, T);
        expect(await store.getAgent(s.samAgent.id)).toEqual({ ...s.samAgent, lastUsedAt: T });
        await store.putAgent({ ...s.devAgent, revokedAt: T });
        await store.touchAgent(s.devAgent.id, "2026-12-08T11:00:00.000Z");
        expect(await store.getAgent(s.devAgent.id)).toEqual({ ...s.devAgent, revokedAt: T });
        await store.touchAgent("agt_nope", T);
      });
    });

    describe("read cursors", () => {
      it("starts at null, never moves backwards, and is separate per reader and per room", async () => {
        const { store, s } = await fresh();
        expect(await store.getReadCursor(s.launch.id, s.samAgent.id)).toBeNull();
        await store.setReadCursor(s.launch.id, s.samAgent.id, 0);
        expect(await store.getReadCursor(s.launch.id, s.samAgent.id)).toBe(0);
        await store.setReadCursor(s.launch.id, s.samAgent.id, 7);
        await store.setReadCursor(s.launch.id, s.samAgent.id, 3);
        expect(await store.getReadCursor(s.launch.id, s.samAgent.id)).toBe(7);
        await store.setReadCursor(s.launch.id, s.samAgent.id, 9);
        expect(await store.getReadCursor(s.launch.id, s.samAgent.id)).toBe(9);
        expect(await store.getReadCursor(s.launch.id, s.devAgent.id)).toBeNull();
        expect(await store.getReadCursor(s.launch.id, s.sam.id)).toBeNull();
        expect(await store.getReadCursor(s.site.id, s.samAgent.id)).toBeNull();
      });
    });

    describe("admin log", () => {
      it("is newest first, per team, limited, and leaves with the team", async () => {
        const { store, s } = await fresh();
        const event = (n: number, teamId: string) => ({
          id: `aud_${teamId}_${String(n).padStart(3, "0")}`,
          teamId,
          at: new Date(Date.UTC(2026, 11, 8, 10, 0, n)).toISOString(),
          actorId: s.sam.id,
          actorName: s.sam.name,
          action: "invite.made",
          detail: { email: `p${n}@x.test` },
        });
        expect(await store.listAudit(s.team.id)).toEqual([]);
        for (let n = 0; n < 205; n++) await store.appendAudit(event(n, s.team.id));
        await store.appendAudit(event(1, s.otherTeam.id));
        expect((await store.listAudit(s.team.id, { limit: 2 }))).toEqual([event(204, s.team.id), event(203, s.team.id)]);
        expect(await store.listAudit(s.team.id)).toHaveLength(50);
        expect(await store.listAudit(s.team.id, { limit: 999 })).toHaveLength(200);
        await store.deleteTeam(s.team.id);
        expect(await store.listAudit(s.team.id)).toEqual([]);
        expect(await store.listAudit(s.otherTeam.id)).toEqual([event(1, s.otherTeam.id)]);
      });

      it("takes a deleted person's name and email out of every team's log", async () => {
        const { store, s } = await fresh();
        const row = (id: string, teamId: string, actorId: string, detail: Record<string, string>) => ({
          id,
          teamId,
          at: "2026-12-08T10:00:00.000Z",
          actorId,
          actorName: actorId === s.sam.id ? s.sam.name : "Other",
          action: "invite.made",
          detail,
        });
        await store.appendAudit(row("aud_1", s.team.id, s.sam.id, { email: "kept@x.test" }));
        await store.appendAudit(row("aud_2", s.otherTeam.id, "per_other", { email: "Sam@X.test", personId: s.sam.id }));
        await store.appendAudit(row("aud_3", s.team.id, "per_other", { email: "kept@x.test" }));
        await store.scrubAudit(s.sam.id, "sam@x.test");
        const [a3, a1] = (await store.listAudit(s.team.id)).sort((a, b) => (a.id < b.id ? 1 : -1));
        expect(a1).toMatchObject({ actorId: s.sam.id, actorName: "Deleted account", detail: { email: "kept@x.test" } });
        expect(a3).toEqual(row("aud_3", s.team.id, "per_other", { email: "kept@x.test" }));
        expect((await store.listAudit(s.otherTeam.id))[0]).toMatchObject({ actorName: "Other", detail: { personId: s.sam.id } });
        expect((await store.listAudit(s.otherTeam.id))[0]!.detail.email).toBeUndefined();
      });
    });

    describe("deleting a team", () => {
      const T = "2026-12-08T10:00:00.000Z";

      it("removes everything of that team, nothing of another, and keeps the accounts", async () => {
        const { store, s } = await fresh();
        const eveAuthor = { personId: s.eve.id, agentId: s.eveAgent.id };
        // The same kinds of record for both teams.
        const fill = async (teamId: string, room: Room, personId: string, agentId: string, author: Author, tag: string) => {
          const r = await commands.postItem(s.ctx, room.id, author, { kind: "task", title: `Task ${tag}` });
          if (!r.ok) throw new Error(r.errors.join("; "));
          const d = await commands.postItem(s.ctx, room.id, author, { kind: "task", title: `Next ${tag}` });
          if (!d.ok) throw new Error(d.errors.join("; "));
          const linked = await commands.linkItems(s.ctx, room.id, author, r.value.item.id, d.value.item.id, "supports");
          if (!linked.ok) throw new Error(linked.errors.join("; "));
          await store.setReadCursor(room.id, agentId, 1);
          const { readLink } = await createReadLink({ roomId: room.id, createdByPersonId: personId, createdAt: T });
          await store.putReadLink(readLink);
          const grant = { id: `grant_${tag}`, clientId: "client_1", personId, teamId, agentId, resource: "https://rooms.test/api/mcp", scope: "rooms", createdAt: T };
          await store.putOAuthGrant(grant);
          const code = { hash: await sha256Hex(`code ${tag}`), clientId: "client_1", redirectUri: "https://ai.test/cb", codeChallenge: "c", resource: grant.resource, personId, teamId, scope: "rooms", grantId: grant.id, expiresAt: T };
          await store.putAuthCode(code);
          const token = { hash: await sha256Hex(`token ${tag}`), kind: "access" as const, grantId: grant.id, expiresAt: T };
          await store.putOAuthToken(token);
          await store.putTeamInvite({ teamId, email: `new-${tag}@x.test`, tokenHash: await sha256Hex(`invite ${tag}`), id: `inv_${tag}`, roomIds: [room.id], invitedByPersonId: personId, createdAt: T });
          return { grant, code, token, readLink };
        };
        const snapshot = async (teamId: string, room: Room, personId: string, agentId: string, o: Awaited<ReturnType<typeof fill>>) => ({
          team: await store.getTeam(teamId),
          memberships: await store.listMemberships({ teamId }),
          rooms: await store.listRooms(teamId),
          members: await store.listRoomMembers(room.id),
          items: await store.listItems(room.id),
          links: await store.listLinks(room.id),
          events: await store.timeline({ roomId: room.id }),
          cursor: await store.getReadCursor(room.id, agentId),
          readLinks: await store.listReadLinks(room.id),
          agents: await store.listAgents({ teamId }),
          grants: await store.listOAuthGrants({ personId, teamId }),
          code: await store.getAuthCode(o.code.hash),
          token: await store.getOAuthToken(o.token.hash),
          invites: await store.listTeamInvites({ teamId }),
        });
        await store.putOAuthClient({ id: "client_1", name: "AI", redirectUris: ["https://ai.test/cb"], method: "dcr", createdAt: T });
        await store.setPasswordHash(s.sam.id, "hash-of-sam");
        const mine = await fill(s.team.id, s.launch, s.sam.id, s.samAgent.id, s.samAuthor, "one");
        const theirs = await fill(s.otherTeam.id, s.secret, s.eve.id, s.eveAgent.id, eveAuthor, "two");
        const before = await snapshot(s.otherTeam.id, s.secret, s.eve.id, s.eveAgent.id, theirs);

        await store.deleteTeam(s.team.id);
        await store.deleteTeam(s.team.id);

        const gone = await snapshot(s.team.id, s.launch, s.sam.id, s.samAgent.id, mine);
        expect(gone).toEqual({ team: null, memberships: [], rooms: [], members: [], items: [], links: [], events: [], cursor: null, readLinks: [], agents: [], grants: [], code: null, token: null, invites: [] });
        expect(await store.getTeamBySlug("acme")).toBeNull();
        expect(await store.getOAuthGrant(mine.grant.id)).toBeNull();
        expect(await store.getReadLinkByTokenHash(mine.readLink.tokenHash)).toBeNull();
        expect(await store.getAgentByTokenHash(s.samAgent.tokenHash)).toBeNull();
        expect(await store.listRoomMembers(s.site.id)).toEqual([]);

        expect(await snapshot(s.otherTeam.id, s.secret, s.eve.id, s.eveAgent.id, theirs)).toEqual(before);
        expect(await store.getPerson(s.sam.id)).toEqual(s.sam);
        expect(await store.getPasswordHash(s.sam.id)).toBe("hash-of-sam");
        expect(await store.getOAuthClient("client_1")).not.toBeNull();
        // The slug is free again, and a new team starts with nothing of the old one.
        await store.putTeam({ id: "team_3", name: "Acme", slug: "acme" });
        expect(await store.listRooms("team_3")).toEqual([]);
      });
    });

    describe("rate limits", () => {
      const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));

      it("allows up to max, then refuses with the time left, until the window rolls over", async () => {
        const { store } = await fresh();
        const hit = (seconds: number) => store.hitRateLimit("k", 60, 3, at(seconds));
        expect(await hit(0)).toEqual({ allowed: true, retryAfterSeconds: 0 });
        expect(await hit(1)).toEqual({ allowed: true, retryAfterSeconds: 0 });
        expect(await hit(2)).toEqual({ allowed: true, retryAfterSeconds: 0 }); // at max
        expect(await hit(10)).toEqual({ allowed: false, retryAfterSeconds: 50 });
        expect(await hit(59)).toEqual({ allowed: false, retryAfterSeconds: 1 });
        expect(await hit(60)).toEqual({ allowed: true, retryAfterSeconds: 0 }); // a new window
        expect((await store.hitRateLimit("other", 60, 1, at(60))).allowed).toBe(true); // keys are separate
      });

      it("counts hits that arrive together", async () => {
        const { store } = await fresh();
        const results = await Promise.all(Array.from({ length: 8 }, () => store.hitRateLimit("k", 60, 5, at(0))));
        expect(results.filter((r) => r.allowed)).toHaveLength(5);
      });

      it("prunes counters whose window started before the cutoff", async () => {
        const { store } = await fresh();
        await store.hitRateLimit("old", 60, 1, at(0));
        await store.hitRateLimit("new", 600, 1, at(100));
        expect(await store.pruneRateLimits(at(50))).toBe(1);
        expect(await store.pruneRateLimits(at(50))).toBe(0);
        expect((await store.hitRateLimit("new", 600, 1, at(101))).allowed).toBe(false);
      });
    });
  });
}
