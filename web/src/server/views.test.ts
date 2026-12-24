import { describe, expect, it } from "vitest";
import { MemoryStore, commands, setPeopleOnly, type Author, type Store } from "@rooms/core";
import { seed, type Seed } from "@rooms/core/testing/fixtures";
import { buildHallway, buildRoomShell } from "./hallway-build";
import * as view from "./view-commands";
import { MESSAGE_PAGE_SIZE, buildDecisions, buildMessages, buildTasks, parseMentions } from "./views-build";

async function setup(): Promise<{ store: Store; s: Seed }> {
  const store = new MemoryStore();
  return { store, s: await seed(store) };
}

const ok = <T>(r: { ok: boolean; value?: T; errors?: string[] }): T => {
  if (!r.ok) throw new Error((r.errors ?? []).join("; "));
  return r.value as T;
};

async function decision(s: Seed, title = "Pick a plan", by: Author = s.samAuthor) {
  const r = ok(await commands.postItem(s.ctx, "room_launch", by, { kind: "decision", title, options: [{ title: "Monthly", summary: "pay monthly" }, { title: "Annual", summary: "pay yearly" }] }));
  return r.item.id;
}

async function writer(store: Store, s: Seed, who: "sam" | "dev" | "ana" = "sam") {
  const person = { sam: s.sam, dev: s.dev, ana: s.ana }[who];
  const opened = await view.openForWrite(store, "acme", "launch", person);
  if (opened.kind !== "ok") throw new Error(`no write access: ${opened.kind}`);
  return opened;
}

describe("buildDecisions", () => {
  it("groups open, settled and challenged decisions, with stances in words and AI signatures", async () => {
    const { store, s } = await setup();
    const open = await decision(s, "Open one");
    const settled = await decision(s, "Settled one");
    ok(await commands.setAgreement(s.ctx, open, s.devAuthor, "agrees", "fine by me"));
    ok(await commands.decide(s.ctx, settled, s.samAuthor, "o2"));

    const d = (await buildDecisions(store, "acme", "launch", s.dev))!;
    expect(d.open.map((x) => x.title)).toEqual(["Open one"]);
    expect(d.decided.map((x) => x.title)).toEqual(["Settled one"]);
    expect(d.reopen).toEqual([]);
    const card = d.open[0]!;
    expect(card).toMatchObject({ group: "open", statusLabel: "Open", mine: "agrees", waitingOnYou: false, ref: "D-1" });
    expect(card.stances).toHaveLength(1);
    expect(card.stances[0]).toMatchObject({ stance: "agrees", word: "agreed", text: "Dev agreed via ChatGPT", note: "fine by me" });
    expect(card.stances[0]!.person.ai).toMatchObject({ vendor: "ChatGPT", machine: "dev-laptop" });
    expect(card.proposedBy).toMatchObject({ name: "Sam", text: "Sam · Claude Code" });
    const done = d.decided[0]!;
    expect(done).toMatchObject({ statusLabel: "Decided", waitingOnYou: false });
    expect(done.options.find((o) => o.chosen)!.title).toBe("Annual");
    expect(done.decidedBy?.text).toBe("Sam · Claude Code");
    expect(d.waitingOnYou).toBe(0);
    expect(d.log).toBeNull();
    expect(d.canAct).toBe(true);
  });

  it("marks what waits on the viewer, and a person's own stance without an AI has no signature", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    expect((await buildDecisions(store, "acme", "launch", s.dev))!.waitingOnYou).toBe(1);
    const w = await writer(store, s, "dev");
    expect(await view.setStance(w, id, "concern")).toEqual({ ok: "You have a concern." });
    const d = (await buildDecisions(store, "acme", "launch", s.dev))!;
    expect(d.waitingOnYou).toBe(0);
    expect(d.open[0]).toMatchObject({ mine: "concern" });
    expect(d.open[0]!.stances[0]!.person.ai).toBeUndefined();
    expect(d.open[0]!.stances[0]!.text).toBe("Dev has a concern");
  });

  it("splits evidence into for and against, and lists revisit promises in words", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    const e1 = ok(await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "evidence", subtype: "quote", body: "Buyers like annual", quote: "I'd pay yearly", source: { label: "Interview 3", url: "https://example.com/i3" } })).item.id;
    const e2 = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "evidence", subtype: "risk", body: "Churn may rise" })).item.id;
    ok(await commands.linkItems(s.ctx, "room_launch", s.devAuthor, e1, id, "supports"));
    ok(await commands.linkItems(s.ctx, "room_launch", s.samAuthor, e2, id, "contradicts"));
    const c1 = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "check", decisionId: id, condition: "churn passes 4%", ownerPersonId: s.sam.id, dueOn: "2026-12-30" })).item.id;
    ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "check", decisionId: id, condition: "testers get lost", ownerPersonId: s.dev.id, dueOn: "2027-02-26" }));
    ok(await commands.postCheckResult(s.ctx, c1, s.samAuthor, { value: "4.6%", met: false }));

    const card = (await buildDecisions(store, "acme", "launch", s.sam))!.open[0]!;
    expect(card.evidence.for).toHaveLength(1);
    expect(card.evidence.for[0]).toMatchObject({ quote: "I'd pay yearly", source: { label: "Interview 3", url: "https://example.com/i3" } });
    expect(card.evidence.for[0]!.by.text).toBe("Dev · ChatGPT");
    expect(card.evidence.against.map((x) => x.body)).toEqual(["Churn may rise"]);
    expect(card.promises.map((p) => p.text)).toEqual(["Revisit 26 Feb 2027 if testers get lost", "Rethink if churn passes 4% · now 4.6%"]);
    expect(card.promises[1]).toMatchObject({ bad: true, done: true });
    expect(card.promises[0]!.owner).toBe("Dev");
  });

  it("handles a reopen request: waits on members, keep and reopen answers, and stops when everyone answered", async () => {
    const { store, s } = await setup();
    // Add Ana to the room so there are three members: Sam, Dev, Ana.
    await store.addRoomMember({ roomId: "room_launch", personId: s.ana.id });
    const id = await decision(s);
    ok(await commands.decide(s.ctx, id, s.samAuthor, "o1"));
    const ev = ok(await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "evidence", subtype: "risk", body: "New data says otherwise" })).item.id;
    ok(await commands.linkItems(s.ctx, "room_launch", s.devAuthor, ev, id, "contradicts"));

    let sam = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(sam.decided).toEqual([]);
    expect(sam.reopen).toHaveLength(1);
    const card = sam.reopen[0]!;
    expect(card).toMatchObject({ group: "reopen", statusLabel: "Rethink proposed", waitingOnYou: true });
    expect(card.reopen!.evidence.map((e) => e.body)).toEqual(["New data says otherwise"]);
    expect(card.reopen!.waitingOn.map((p) => p.name)).toEqual(["Ana", "Sam"]); // Dev raised it, so Dev is not waited on
    expect(sam.waitingOnYou).toBe(1);
    // The hallway and shell count it too.
    expect((await buildHallway(store, "acme", s.sam))!.rooms[0]!.waitingOnYou).toBe(1);
    expect((await buildRoomShell(store, "acme", "launch", s.sam))!.waiting.decisions).toBe(1);
    expect((await buildHallway(store, "acme", s.dev))!.rooms[0]!.waitingOnYou).toBe(0);

    expect(await view.respondToReopen(await writer(store, s, "sam"), id, "keep")).toEqual({ ok: "You kept the decision." });
    sam = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(sam.reopen[0]!.reopen).toMatchObject({ youKept: true, waitingOnYou: false });
    expect(sam.waitingOnYou).toBe(0);
    expect((await view.respondToReopen(await writer(store, s, "sam"), id, "keep")).error).toBeTruthy(); // already answered
    // Undo takes back only Sam's keep: Sam owes an answer again. A second undo has nothing to take back.
    expect(await view.respondToReopen(await writer(store, s, "sam"), id, "undo-keep")).toEqual({ ok: "You took back your keep." });
    sam = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(sam.reopen[0]!.reopen).toMatchObject({ youKept: false, waitingOnYou: true });
    expect((await view.respondToReopen(await writer(store, s, "sam"), id, "undo-keep")).error).toBeTruthy();
    expect(await view.respondToReopen(await writer(store, s, "sam"), id, "keep")).toEqual({ ok: "You kept the decision." });
    // Once everyone has answered, the decision stands and the request is gone.
    expect(await view.respondToReopen(await writer(store, s, "ana"), id, "keep")).toEqual({ ok: "You kept the decision." });
    sam = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(sam.reopen).toEqual([]);
    expect(sam.decided.map((c) => c.id)).toEqual([id]);
  });

  it("reopens the decision when a member agrees to reopen, ending the request for everyone", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    ok(await commands.decide(s.ctx, id, s.samAuthor, "o1"));
    const ev = ok(await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "evidence", subtype: "claim", body: "Wrong call" })).item.id;
    ok(await commands.linkItems(s.ctx, "room_launch", s.devAuthor, ev, id, "contradicts"));
    expect(await view.respondToReopen(await writer(store, s, "sam"), id, "reopen")).toEqual({ ok: "The decision is open again." });
    const d = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(d.reopen).toEqual([]);
    expect(d.open[0]).toMatchObject({ id, status: "reopened", statusLabel: "Reopened" });
    expect((await buildHallway(store, "acme", s.dev))!.rooms[0]!.waitingOnYou).toBe(1); // open again, Dev set no stance
  });

  it("answers a reopen request only when one exists", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    ok(await commands.decide(s.ctx, id, s.samAuthor, "o1"));
    expect((await view.respondToReopen(await writer(store, s, "dev"), id, "reopen")).error).toBe("Nobody is asking to reopen this decision.");
    expect((await view.respondToReopen(await writer(store, s, "dev"), id, "maybe")).error).toBeTruthy();
  });

  it("returns the cross-room log for a people-only room, with room names and links, and null for non-members", async () => {
    const { store, s } = await setup();
    await setPeopleOnly(store, "room_launch", true, "2026-12-09T10:00:00.000Z");
    const here = await decision(s, "Here");
    ok(await commands.decide(s.ctx, here, s.samAuthor, "o1"));
    ok(await commands.postItem(s.ctx, "room_site", s.samAuthor, { kind: "decision", title: "On the site", options: [{ title: "A", summary: "a" }] }));
    const d = (await buildDecisions(store, "acme", "launch", s.sam))!;
    expect(d.room.peopleOnly).toBe(true);
    expect(d.log!.map((r) => `${r.room.name}:${r.title}`).sort()).toEqual(["Launch:Here", "Site:On the site"]);
    const row = d.log!.find((r) => r.title === "Here")!;
    expect(row).toMatchObject({ statusLabel: "Decided", chosen: "Monthly", decidedBy: "Sam", href: "/t/acme/r/launch", waitingOnYou: false });
    // The open decision in another room waits on Sam, so the log can show the marker for rooms other than this one.
    expect(d.log!.find((r) => r.title === "On the site")).toMatchObject({ waitingOnYou: true, room: { name: "Site" } });
    // Dev is in Launch only: the log has no Site rows.
    expect((await buildDecisions(store, "acme", "launch", s.dev))!.log!.map((r) => r.room.name)).toEqual(["Launch"]);
    expect(await buildDecisions(store, "acme", "launch", s.ana)).toBeNull();
    expect(await buildDecisions(store, "acme", "nope", s.sam)).toBeNull();
  });
});

describe("stance commands", () => {
  it("sets, replaces and clears the viewer's own stance, and refuses settled decisions", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    const w = await writer(store, s, "dev");
    await view.setStance(w, id, "agrees");
    await view.setStance(w, id, "concern");
    expect(((await store.getItem(id)) as { agreement: unknown[] }).agreement).toEqual([{ personId: s.dev.id, stance: "concern" }]);
    expect(await view.setStance(w, id, "clear")).toEqual({ ok: "Not yet." });
    expect(((await store.getItem(id)) as { agreement: unknown[] }).agreement).toEqual([]);
    const before = (await store.timeline({ roomId: "room_launch", limit: 100 })).length;
    expect(await view.setStance(w, id, "clear")).toEqual({ ok: "Not yet." }); // nothing to clear: no event
    expect((await store.timeline({ roomId: "room_launch", limit: 100 })).length).toBe(before);
    expect((await view.setStance(w, id, "disagrees")).error).toBeTruthy();
    ok(await commands.decide(s.ctx, id, s.samAuthor, "o1"));
    expect((await view.setStance(w, id, "agrees")).error).toContain("settled");
  });

  it("signs the event with the person, and refuses items from other rooms and non-decisions", async () => {
    const { store, s } = await setup();
    const id = await decision(s);
    const w = await writer(store, s, "dev");
    await view.setStance(w, id, "agrees");
    const events = await store.timeline({ roomId: "room_launch", order: "desc", limit: 1 });
    expect(events[0]).toMatchObject({ type: "decision.agreement_set", author: { personId: s.dev.id, agentId: null } });
    const other = ok(await commands.postItem(s.ctx, "room_site", s.samAuthor, { kind: "decision", title: "Elsewhere", options: [{ title: "A", summary: "a" }] })).item.id;
    expect((await view.setStance(w, other, "agrees")).error).toBe("That item is not in this room.");
    const t = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "T" })).item.id;
    expect((await view.setStance(w, t, "agrees")).error).toBe("That item is not a decision.");
    expect((await view.setStance(w, "", "agrees")).error).toBeTruthy();
  });

  it("needs room access, and an archived room is read-only", async () => {
    const { store, s } = await setup();
    expect((await view.openForWrite(store, "acme", "launch", s.ana)).kind).toBe("none");
    expect((await view.openForWrite(store, "acme", "nope", s.sam)).kind).toBe("none");
    await store.putRoom({ ...s.launch, archivedAt: "2026-12-09T10:00:00.000Z" });
    expect((await view.openForWrite(store, "acme", "launch", s.sam)).kind).toBe("archived");
    expect((await buildDecisions(store, "acme", "launch", s.sam))!.canAct).toBe(false);
    expect((await buildTasks(store, "acme", "launch", s.sam))!.canAct).toBe(false);
  });
});

describe("buildTasks and task commands", () => {
  it("lists Open, In progress and Done with holder, age and what the viewer can do", async () => {
    const { store, s } = await setup();
    const t1 = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Write page", body: "Use the new copy" })).item.id;
    const t2 = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Review" })).item.id;
    const t3 = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Ship" })).item.id;
    const dec = await decision(s);
    ok(await commands.linkItems(s.ctx, "room_launch", s.samAuthor, t1, dec, "implements"));
    ok(await commands.claimTask(s.ctx, t2, s.devAuthor));
    ok(await commands.claimTask(s.ctx, t3, s.samAuthor));
    ok(await commands.completeTask(s.ctx, t3, s.samAuthor));

    const asDev = (await buildTasks(store, "acme", "launch", s.dev, () => "2026-12-11T09:00:00.000Z"))!;
    expect(asDev.sections.map((x) => [x.key, x.title, x.count, x.folded])).toEqual([
      ["unclaimed", "Open", 1, false],
      ["progress", "In progress", 1, false],
      ["done", "Done", 1, true],
    ]);
    const open = asDev.sections[0]!.tasks[0]!;
    expect(open).toMatchObject({ ref: "T-1", title: "Write page", note: "Use the new copy", ageDays: 2, status: "open" });
    expect(open.about).toEqual([{ id: dec, ref: "D-1", title: "Pick a plan" }]);
    expect(open.can).toEqual({ claim: true, release: false, complete: false }); // Dev did not create it
    const mine = asDev.sections[1]!.tasks[0]!;
    expect(mine.holder?.text).toBe("Dev · ChatGPT");
    expect(mine.can).toEqual({ claim: false, release: true, complete: true });
    const asSam = (await buildTasks(store, "acme", "launch", s.sam, () => "2026-12-11T09:00:00.000Z"))!;
    expect(asSam.sections[0]!.tasks[0]!.can).toEqual({ claim: true, release: false, complete: true }); // creator may close an open task
    expect(asSam.sections[1]!.tasks[0]!.can).toEqual({ claim: false, release: false, complete: false }); // Dev's, not stale
    expect(asSam.sections[2]!.tasks[0]).toMatchObject({ ref: "T-3", status: "done", can: { claim: false, release: false, complete: false } });
  });

  it("lets anyone release a stale claim", async () => {
    const { store, s } = await setup();
    const t = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Old" })).item.id;
    ok(await commands.claimTask(s.ctx, t, s.devAuthor));
    const late = () => "2026-12-20T10:00:00.000Z";
    const card = (await buildTasks(store, "acme", "launch", s.sam, late))!.sections[1]!.tasks[0]!;
    expect(card).toMatchObject({ stale: true, can: { release: true } });
    expect(await view.releaseTask(await writer(store, s, "sam"), t, late)).toEqual({ ok: "Released." });
    expect((await buildTasks(store, "acme", "launch", s.sam, late))!.sections[0]!.count).toBe(1);
  });

  it("claims, releases and completes through core, signed by the person, with core's refusals shown", async () => {
    const { store, s } = await setup();
    const t = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Do" })).item.id;
    const dev = await writer(store, s, "dev");
    const sam = await writer(store, s, "sam");
    expect(await view.claimTask(dev, t)).toEqual({ ok: "You claimed it." });
    expect((await view.claimTask(sam, t)).error).toContain("already claimed");
    expect((await view.completeTask(sam, t)).error).toContain("claimed by");
    expect((await view.releaseTask(sam, t)).error).toContain("claimed by");
    expect(await view.completeTask(dev, t)).toEqual({ ok: "Marked done." });
    const events = await store.timeline({ roomId: "room_launch", limit: 100 });
    expect(events.map((e) => e.type)).toEqual(["task.created", "task.claimed", "task.completed"]);
    expect(events[1]!.author).toEqual({ personId: s.dev.id, agentId: null });
  });
});

describe("parseMentions", () => {
  const members = [
    { id: "p1", email: "a@x.test", name: "Sam Okafor" },
    { id: "p2", email: "b@x.test", name: "Dev Rao" },
    { id: "p3", email: "c@x.test", name: "Dev Lin" },
  ];
  it("marks full names, unique first names, and the viewer", () => {
    const parts = parseMentions("Hi @Sam, can @Dev Rao look? Mail sam@x.test or @Nobody", members, "p1");
    expect(parts.filter((p) => p.t === "mention")).toEqual([
      { t: "mention", text: "@Sam", personId: "p1", you: true },
      { t: "mention", text: "@Dev Rao", personId: "p2", you: false },
    ]);
    expect(parts.map((p) => p.text).join("")).toBe("Hi @Sam, can @Dev Rao look? Mail sam@x.test or @Nobody");
  });
  it("does not guess an ambiguous first name", () => {
    expect(parseMentions("ping @Dev", members, "p1")).toEqual([{ t: "text", text: "ping @Dev" }]);
  });
});

describe("buildMessages and postMessage", () => {
  async function chat(s: Seed, n: number) {
    const ids: string[] = [];
    for (let i = 1; i <= n; i++) {
      const by = i % 3 === 0 ? s.devAuthor : i % 3 === 1 ? { personId: s.sam.id, agentId: null } : s.samAuthor;
      ids.push(ok(await commands.postItem(s.ctx, "room_launch", by, { kind: "message", body: `Message number ${i}` })).item.id);
    }
    return ids;
  }

  it("shows people, AI and system lines newest last, with mentions and recipients marked", async () => {
    const { store, s } = await setup();
    const d = await decision(s, "Pricing");
    ok(await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "message", body: "@Sam please look", to: { personId: s.sam.id }, parentId: d }));
    const t = ok(await commands.postItem(s.ctx, "room_launch", s.samAuthor, { kind: "task", title: "Build page" })).item.id;
    ok(await commands.claimTask(s.ctx, t, s.devAuthor));
    ok(await commands.postItem(s.ctx, "room_launch", { personId: s.sam.id, agentId: null }, { kind: "message", body: "Plain from Sam" }));

    const m = (await buildMessages(store, "acme", "launch", s.sam))!;
    expect(m.canPost).toBe(true);
    expect(m.entries.map((e) => [e.type, e.author?.text ?? "-", e.body.map((p) => p.text).join("")])).toEqual([
      ["system", "-", "Sam · Claude Code opened D-1: Pricing"],
      ["message", "Dev · ChatGPT", "@Sam please look"],
      ["system", "-", "Sam · Claude Code added T-1: Build page"],
      ["system", "-", "Dev · ChatGPT claimed T-1: Build page"],
      ["message", "Sam", "Plain from Sam"],
    ]);
    const mention = m.entries[1]!;
    expect(mention).toMatchObject({ mentionsYou: true, to: "Sam", parent: { ref: "D-1", kind: "decision", excerpt: "Pricing", author: "Sam" } });
    expect(mention.body[0]).toEqual({ t: "mention", text: "@Sam", personId: s.sam.id, you: true });
    expect(m.entries[0]!.items).toEqual([{ id: d, ref: "D-1", kind: "decision", title: "Pricing" }]);
    expect(m.counts).toEqual({ all: 5, people: 1, items: 4, mentions: 1 });
    expect(m.people.map((p) => p.name)).toEqual(["Dev", "Sam"].sort());
  });

  it("filters: people, decisions and tasks, mentions of you; and mentions include messages to your AI", async () => {
    const { store, s } = await setup();
    const d = await decision(s, "Pricing");
    ok(await commands.postItem(s.ctx, "room_launch", s.devAuthor, { kind: "message", body: "About pricing", parentId: d }));
    ok(await commands.postItem(s.ctx, "room_launch", { personId: s.dev.id, agentId: null }, { kind: "message", body: "Hello" }));
    ok(await commands.postItem(s.ctx, "room_launch", { personId: s.dev.id, agentId: null }, { kind: "message", body: "For your AI", to: { agentId: s.samAgent.id } }));
    const get = async (filter: "all" | "people" | "items" | "mentions") => (await buildMessages(store, "acme", "launch", s.sam, { filter }))!.entries.map((e) => e.body.map((p) => p.text).join(""));
    expect(await get("people")).toEqual(["Hello", "For your AI"]);
    expect(await get("items")).toEqual(["Sam · Claude Code opened D-1: Pricing", "About pricing"]);
    expect(await get("mentions")).toEqual(["For your AI"]);
    expect((await get("all")).length).toBe(4);
  });

  it("searches text, authors, refs and titles, and keeps filter counts", async () => {
    const { store, s } = await setup();
    await decision(s, "Pricing");
    ok(await commands.postItem(s.ctx, "room_launch", { personId: s.dev.id, agentId: null }, { kind: "message", body: "Annual plans look right" }));
    ok(await commands.postItem(s.ctx, "room_launch", { personId: s.sam.id, agentId: null }, { kind: "message", body: "Monthly is simpler" }));
    const text = (m: { entries: Array<{ body: Array<{ text: string }> }> }) => m.entries.map((e) => e.body.map((p) => p.text).join(""));
    expect(text((await buildMessages(store, "acme", "launch", s.sam, { q: "annual" }))!)).toEqual(["Annual plans look right"]);
    expect(text((await buildMessages(store, "acme", "launch", s.sam, { q: "dev annual" }))!)).toEqual(["Annual plans look right"]);
    expect(text((await buildMessages(store, "acme", "launch", s.sam, { q: "d-1" }))!)).toEqual(["Sam · Claude Code opened D-1: Pricing"]);
    const none = (await buildMessages(store, "acme", "launch", s.sam, { q: "zzz" }))!;
    expect(none).toMatchObject({ entries: [], total: 0, nextBefore: null, nextAfter: null });
    const m = (await buildMessages(store, "acme", "launch", s.sam, { q: "plans", filter: "people" }))!;
    expect(m.counts).toEqual({ all: 1, people: 1, items: 0, mentions: 0 });
    expect(m.query).toMatchObject({ q: "plans", filter: "people" });
  });

  it("pages 50 at a time, newest last, with before and after cursors and a date jump", async () => {
    const { store, s } = await setup();
    await chat(s, 120);
    expect(MESSAGE_PAGE_SIZE).toBe(50);
    const num = (m: { entries: Array<{ body: Array<{ text: string }> }> }) => m.entries.map((e) => Number(e.body[0]!.text.split(" ").pop()));
    const p1 = (await buildMessages(store, "acme", "launch", s.sam))!;
    expect(p1.total).toBe(120);
    expect(num(p1)).toEqual(Array.from({ length: 50 }, (_, i) => 71 + i));
    expect(p1.nextAfter).toBeNull();
    const p2 = (await buildMessages(store, "acme", "launch", s.sam, { before: p1.nextBefore! }))!;
    expect(num(p2)).toEqual(Array.from({ length: 50 }, (_, i) => 21 + i));
    expect(p2.nextAfter).not.toBeNull();
    const p3 = (await buildMessages(store, "acme", "launch", s.sam, { before: p2.nextBefore! }))!;
    expect(num(p3)).toEqual(Array.from({ length: 20 }, (_, i) => 1 + i));
    expect(p3.nextBefore).toBeNull();
    const back = (await buildMessages(store, "acme", "launch", s.sam, { after: p2.nextAfter! }))!;
    expect(num(back)).toEqual(Array.from({ length: 50 }, (_, i) => 71 + i));
    expect(back.nextAfter).toBeNull();
    // The seed clock starts at 2026-12-08T10:00 and moves one second per call: every message is on 8 Dec.
    const jumped = (await buildMessages(store, "acme", "launch", s.sam, { jump: "2026-12-08" }))!;
    expect(num(jumped)).toEqual(Array.from({ length: 50 }, (_, i) => 1 + i));
    expect(jumped.nextBefore).toBeNull();
    expect(jumped.nextAfter).not.toBeNull();
    const past = (await buildMessages(store, "acme", "launch", s.sam, { jump: "2027-01-01" }))!;
    expect(num(past)).toEqual(Array.from({ length: 50 }, (_, i) => 71 + i)); // nothing after: shows the newest page
  });

  it("posts as the person, threaded and addressed, and refuses bad targets", async () => {
    const { store, s } = await setup();
    const d = await decision(s);
    const dev = await writer(store, s, "dev");
    expect(await view.postMessage(dev, { body: "  I have a concern  ", on: d, to: s.sam.id })).toEqual({ ok: "Posted.", id: expect.any(String), at: expect.any(String) });
    const msg = (await store.listItems("room_launch")).find((i) => i.kind === "message")!;
    expect(msg).toMatchObject({ body: "I have a concern", parentId: d, to: { personId: s.sam.id }, author: { personId: s.dev.id, agentId: null } });
    expect((await view.postMessage(dev, { body: "   " })).error).toBe("Write something to post.");
    expect((await view.postMessage(dev, { body: "x", on: "nope" })).error).toBe("That item is not in this room.");
    expect((await view.postMessage(dev, { body: "x", to: s.ana.id })).error).toBe("That person is not in this room.");
    const m = (await buildMessages(store, "acme", "launch", s.sam))!;
    expect(m.entries.at(-1)).toMatchObject({ type: "message", to: "Sam", parent: { ref: "D-1" } });
  });

  const KEY = "0123456789abcdef0123456789abcdef";
  const messages = async (store: Store, room = "room_launch") => (await store.listItems(room)).filter((i) => i.kind === "message");

  it("takes one send once: a repeat of its key, also an overlapping one, finds the stored message", async () => {
    const { store, s } = await setup();
    const sam = await writer(store, s);
    const first = await view.postMessage(sam, { body: "Once", key: KEY });
    expect(first).toEqual({ ok: "Posted.", id: expect.any(String), at: expect.any(String) });
    expect(await view.postMessage(sam, { body: "Once", key: KEY })).toEqual(first);
    const [a, b] = await Promise.all([view.postMessage(sam, { body: "Twice at once", key: `${KEY}2` }), view.postMessage(sam, { body: "Twice at once", key: `${KEY}2` })]);
    expect(a.error).toBeUndefined();
    expect(b).toEqual(a);
    expect((await messages(store)).map((m) => m.id).sort()).toEqual([first.id!, a.id!].sort());
    const events = await store.timeline({ roomId: "room_launch" });
    expect(events.filter((e) => e.type === "message.created")).toHaveLength(2);
  });

  it("keeps the same key from another person or room apart", async () => {
    const { store, s } = await setup();
    const sam = await writer(store, s);
    const dev = await writer(store, s, "dev");
    const ids = [
      (await view.postMessage(sam, { body: "Mine", key: KEY })).id,
      (await view.postMessage(dev, { body: "Mine", key: KEY })).id,
      (await view.postMessage({ ...sam, room: (await store.getRoom("room_site"))! }, { body: "Mine", key: KEY })).id,
    ];
    expect(new Set(ids).size).toBe(3);
    expect(await messages(store)).toHaveLength(2);
    expect(await messages(store, "room_site")).toHaveLength(1);
  });

  it("posts every time without a key, or with one that is not well formed", async () => {
    const { store, s } = await setup();
    const sam = await writer(store, s);
    for (const key of [undefined, "short", "x".repeat(65), "not a key, not a key"]) {
      await view.postMessage(sam, { body: "Again", key });
      await view.postMessage(sam, { body: "Again", key });
    }
    expect(await messages(store)).toHaveLength(8);
  });

  it("is null for non-members, and a people-only room never leaks past its members", async () => {
    const { store, s } = await setup();
    expect(await buildMessages(store, "acme", "launch", s.ana)).toBeNull();
    expect(await buildMessages(store, "acme", "launch", s.eve)).toBeNull();
    expect(await buildTasks(store, "acme", "launch", s.ana)).toBeNull();
    expect(await buildDecisions(store, "acme", "launch", s.eve)).toBeNull();
  });
});
