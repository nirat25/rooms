/**
 * Decision log (R2-T10). Decisions across every room a person belongs to,
 * newest change first.
 *
 * Works over any Store, so memory, SQLite and Postgres share one rule set.
 * Access goes through `authorizeRoom`, so the same checks apply as everywhere
 * else: only rooms the person is a member of, and an agent never sees a
 * people-only room (not even as a gap).
 *
 * Status is one of open, decided, reopened, or "rethink proposed": a decided
 * decision that someone has challenged (a `contradicts` link made after it was
 * decided) and that some room member has not yet answered (see `reopenRequest`).
 * Once every member has answered "keep", the decision stands and reads "decided".
 */
import { actingPersonId, authorizeRoom, type Principal } from "./permissions";
import { reopenRequest } from "./decisions";
import { err, ok, type Result } from "./result";
import { itemRef, type Author, type CheckItem, type DecisionItem, type Item, type Room } from "./schemas";
import type { Store } from "./store";

export type DecisionLogStatus = "open" | "decided" | "reopened" | "rethink proposed";

export interface DecisionLogEntry {
  room: { id: string; slug: string; name: string; teamId: string; archived: boolean };
  decisionId: string;
  /** Human reference, for example "D-3". */
  ref: string;
  title: string;
  status: DecisionLogStatus;
  /** Who made the latest decision. Null until decided, or when the log has no such event. */
  decidedBy: Author | null;
  decidedAt: string | null;
  chosenOption: { id: string; title: string } | null;
  /** The earliest open check promised for this decision. Null when there is none. */
  nextRevisit: { checkId: string; condition: string; dueOn: string; ownerPersonId: string } | null;
  /** Latest of created, decided and reopened. The sort key. */
  changedAt: string;
  /** Who put the decision on the table. */
  proposedBy: Author;
  /** For "rethink proposed": the person who raised the newest challenge. Null otherwise. */
  raisedBy: Author | null;
  /**
   * The acting person owes an answer here: an open or reopened decision where they have no stance,
   * or a "rethink proposed" decision they have not answered. Never true for a settled one.
   */
  waitingOnYou: boolean;
}

export interface DecisionLogOptions {
  /** Only these statuses. Default: all. */
  statuses?: DecisionLogStatus[];
  /** Only this room (still access-checked). */
  roomId?: string;
  /** Max entries. Default 200. */
  limit?: number;
}

const EVENT_PAGE = 500;

async function lastDeciders(store: Store, roomId: string): Promise<Map<string, Author>> {
  const out = new Map<string, Author>();
  let after = 0;
  for (;;) {
    const page = await store.timeline({ roomId, kinds: ["decision"], afterSeq: after, limit: EVENT_PAGE, order: "asc" });
    for (const e of page) {
      if (e.type !== "decision.decided") continue;
      for (const it of e.payload.items) if (it.kind === "decision") out.set(it.id, e.author);
    }
    if (page.length < EVENT_PAGE) return out;
    after = page[page.length - 1]!.seq;
  }
}

async function entriesFor(store: Store, room: Room, me: string): Promise<DecisionLogEntry[]> {
  const items: Item[] = await store.listItems(room.id, { kinds: ["decision", "check"] });
  const decisions = items.filter((i): i is DecisionItem => i.kind === "decision");
  if (decisions.length === 0) return [];
  const checks = items.filter((i): i is CheckItem => i.kind === "check" && !i.result);
  const links = await store.listLinks(room.id);
  const memberIds = (await store.listRoomMembers(room.id)).map((m) => m.personId).sort();
  const deciders = decisions.some((d) => d.status === "decided") ? await lastDeciders(store, room.id) : new Map<string, Author>();

  return decisions.map((d): DecisionLogEntry => {
    const req = reopenRequest(d, links, memberIds);
    const challenged = !!req && req.open;
    const newest = challenged
      ? links
          .filter((l) => l.kind === "contradicts" && l.toId === d.id && l.createdAt > d.decidedAt!)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1))[0]
      : undefined;
    const waitingOnYou = challenged
      ? req!.waitingOn.includes(me)
      : d.status !== "decided" && !d.agreement.some((a) => a.personId === me);
    const status: DecisionLogStatus = challenged ? "rethink proposed" : d.status;
    const next = checks
      .filter((c) => c.decisionId === d.id)
      .sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : a.id < b.id ? -1 : 1))[0];
    const chosen = d.chosenOptionId ? d.options.find((o) => o.id === d.chosenOptionId) : undefined;
    return {
      room: { id: room.id, slug: room.slug, name: room.name, teamId: room.teamId, archived: !!room.archivedAt },
      decisionId: d.id,
      ref: itemRef(d),
      title: d.title,
      status,
      decidedBy: d.status === "decided" ? (deciders.get(d.id) ?? null) : null,
      decidedAt: d.status === "decided" ? (d.decidedAt ?? null) : null,
      chosenOption: chosen ? { id: chosen.id, title: chosen.title } : null,
      nextRevisit: next ? { checkId: next.id, condition: next.condition, dueOn: next.dueOn, ownerPersonId: next.ownerPersonId } : null,
      changedAt: [d.createdAt, d.decidedAt, d.reopenedAt].filter((x): x is string => !!x).sort().pop()!,
      proposedBy: d.author,
      raisedBy: newest ? newest.author : null,
      waitingOnYou,
    };
  });
}

/** Decisions across the rooms the acting person belongs to, newest change first. Read links cannot use it. */
export async function decisionLog(
  store: Store,
  p: Principal,
  opts: DecisionLogOptions = {},
): Promise<Result<DecisionLogEntry[]>> {
  const personId = actingPersonId(p);
  if (!personId) return err("forbidden", "A read link cannot list decisions across rooms.");
  const teamIds = new Set<string>();
  if (p.type === "agent") {
    if (p.agent.revokedAt) return err("forbidden", `Agent "${p.agent.label}" has been revoked.`);
    teamIds.add(p.agent.teamId);
  } else {
    for (const m of await store.listMemberships({ personId })) teamIds.add(m.teamId);
  }
  const all: DecisionLogEntry[] = [];
  for (const teamId of [...teamIds].sort()) {
    for (const room of await store.listRooms(teamId)) {
      if (opts.roomId && room.id !== opts.roomId) continue;
      const grant = await authorizeRoom(store, p, room.id, "read");
      if (!grant.ok) continue; // not a member, revoked, or hidden from this principal
      all.push(...(await entriesFor(store, grant.value.room, personId)));
    }
  }
  const wanted = opts.statuses ? new Set(opts.statuses) : null;
  const list = all
    .filter((e) => !wanted || wanted.has(e.status))
    .sort((a, b) => (a.changedAt < b.changedAt ? 1 : a.changedAt > b.changedAt ? -1 : a.decisionId < b.decisionId ? 1 : -1));
  return ok(list.slice(0, opts.limit ?? 200));
}
