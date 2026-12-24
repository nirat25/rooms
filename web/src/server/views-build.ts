// Builders for the three room views. They take a Store and a person, never a session, so tests can
// run them on the memory store. `views.ts` adds the signed-in person.
import {
  authorizeRoom,
  decisionLog,
  decisions as decisionRules,
  isPeopleOnly,
  isStaleClaim,
  itemRef,
  type Agent,
  type Author,
  type CheckItem,
  type DecisionItem,
  type EvidenceItem,
  type Event,
  type Item,
  type Link,
  type MessageItem,
  type Person,
  type Room,
  type Store,
  type TaskItem,
  type Team,
  personIdsIn,
  isDecisionReason,
} from "@rooms/core";
import { VENDOR_LABELS } from "../lib/mcp-config";
import { initialsOf } from "./hallway-build";
import type {
  Actor,
  BodyPart,
  DecisionCard,
  DecisionLogRow,
  DecisionsData,
  EvidenceView,
  ItemRef,
  MessageEntry,
  MessageFilter,
  MessagesData,
  MessagesQuery,
  PromiseView,
  ReopenRequestView,
  Stance,
  StanceView,
  TaskCard,
  TasksData,
  TaskSection,
} from "./view-types";

export const MESSAGE_PAGE_SIZE = 50;

const byNewest = <T extends { id: string }>(key: (x: T) => string) => (a: T, b: T) => {
  const ka = key(a);
  const kb = key(b);
  return ka < kb ? 1 : ka > kb ? -1 : a.id < b.id ? 1 : -1;
};
const clip = (s: string, n = 140) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1).trimEnd()}…` : one;
};

// ---------- room context ----------

interface RoomContext {
  store: Store;
  team: Team;
  room: Room;
  viewer: Person;
  canAct: boolean;
  /** Room members, in stable team order. */
  members: Person[];
  /** Every person in the team (an author may have left the room). */
  people: Map<string, Person>;
  order: string[];
  agents: Map<string, Agent>;
  items: Item[];
  links: Link[];
  itemsById: Map<string, Item>;
  /** Who made the newest decision.decided event per decision. Filled by the decisions builder. */
  deciders: Map<string, Author>;
  actor(a: Author): Actor;
  person(id: string): Actor;
}

/** Team, room and viewer for a read. Null unless the viewer is in the team and the room. */
async function openRoom(store: Store, teamSlug: string, roomSlug: string, viewer: Person): Promise<RoomContext | null> {
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return null;
  const room = await store.getRoomBySlug(team.id, roomSlug);
  if (!room) return null;
  const principal = { type: "person", personId: viewer.id } as const;
  if (!(await authorizeRoom(store, principal, room.id, "read")).ok) return null;
  const canAct = (await authorizeRoom(store, principal, room.id, "write")).ok;

  const memberships = await store.listMemberships({ teamId: team.id });
  const order = memberships.map((m) => m.personId).sort();
  const people = new Map<string, Person>();
  for (const id of order) {
    const p = await store.getPerson(id);
    if (p) people.set(id, p);
  }
  const memberIds = new Set((await store.listRoomMembers(room.id)).map((m) => m.personId));
  const members = order.filter((id) => memberIds.has(id) && people.has(id)).map((id) => people.get(id)!);
  const agents = new Map((await store.listAgents({ teamId: team.id })).map((a) => [a.id, a]));
  const items = await store.listItems(room.id);
  const links = await store.listLinks(room.id);
  // Someone who has left the team keeps their name on the work they wrote.
  for (const id of personIdsIn(items)) {
    if (people.has(id)) continue;
    const p = await store.getPerson(id);
    if (p) people.set(id, p);
  }

  const person = (id: string): Actor => {
    const p = people.get(id);
    const name = p?.name ?? "Someone";
    return {
      personId: id,
      name,
      initials: initialsOf(name),
      colorIndex: ((Math.max(0, order.indexOf(id)) % 12) + 1),
      text: name,
    };
  };
  const actor = (a: Author): Actor => {
    const base = person(a.personId);
    if (!a.agentId) return base;
    const agent = agents.get(a.agentId);
    const vendor = agent ? VENDOR_LABELS[agent.vendor] : "an AI";
    return {
      ...base,
      ai: { vendor, label: agent?.label ?? vendor, machine: agent?.machine ?? "an unknown machine" },
      text: `${base.name} · ${vendor}`,
    };
  };
  return { store, team, room, viewer, canAct, members, people, order, agents, items, links, itemsById: new Map(items.map((i) => [i.id, i])), deciders: new Map(), actor, person };
}

const roomHead = (c: RoomContext) => ({
  team: { slug: c.team.slug, name: c.team.name },
  room: { id: c.room.id, slug: c.room.slug, name: c.room.name, peopleOnly: isPeopleOnly(c.room) },
  viewer: { personId: c.viewer.id, name: c.viewer.name, initials: c.person(c.viewer.id).initials, colorIndex: c.person(c.viewer.id).colorIndex },
});

const itemTitle = (i: Item): string =>
  i.kind === "task" || i.kind === "decision" ? i.title : i.kind === "check" ? i.condition : clip(i.body, 100);

const toItemRef = (i: Item): ItemRef => ({ id: i.id, ref: itemRef(i), kind: i.kind, title: itemTitle(i) });

// ---------- decisions ----------

const STANCE_WORD: Record<Stance, string> = { agrees: "agreed", concern: "has a concern", disagrees: "disagrees" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function shortDate(dueOn: string, relativeToYear: string): string {
  const [y, m, d] = dueOn.split("-");
  const base = `${Number(d)} ${MONTHS[Number(m) - 1]}`;
  return y === relativeToYear ? base : `${base} ${y}`;
}

function promiseOf(check: CheckItem): PromiseView {
  const base = { id: check.id, dueOn: check.dueOn, owner: "" };
  if (check.result) {
    const bad = !check.result.met;
    return {
      ...base,
      text: bad ? `Rethink if ${check.condition} · now ${check.result.value}` : `Held: ${check.condition} · now ${check.result.value}`,
      bad,
      done: true,
    };
  }
  return { ...base, text: `Revisit ${shortDate(check.dueOn, check.createdAt.slice(0, 4))} if ${check.condition}`, bad: false, done: false };
}

function evidenceView(c: RoomContext, e: EvidenceItem): EvidenceView {
  const quote = e.quote ?? e.source?.quote;
  return {
    id: e.id,
    ref: itemRef(e),
    subtype: e.subtype,
    body: e.body,
    ...(quote ? { quote } : {}),
    ...(e.source ? { source: { label: e.source.label, ...(e.source.url ? { url: e.source.url } : {}) } } : {}),
    by: c.actor(e.author),
    at: e.createdAt,
  };
}

export const statusLabel = (status: "open" | "decided" | "reopened" | "rethink proposed"): string =>
  status === "open" ? "Open" : status === "reopened" ? "Reopened" : status === "decided" ? "Decided" : "Rethink proposed";

function decisionCard(c: RoomContext, d: DecisionItem): DecisionCard {
  const memberIds = c.members.map((m) => m.id);
  const req = decisionRules.reopenRequest(d, c.links, memberIds);
  const reopening = !!req && req.open;
  const group: DecisionCard["group"] = reopening ? "reopen" : d.status === "decided" ? "decided" : "open";

  const evFor: EvidenceView[] = [];
  const evAgainst: EvidenceView[] = [];
  const seen = new Set<string>();
  for (const l of c.links) {
    if (l.toId !== d.id || (l.kind !== "supports" && l.kind !== "contradicts")) continue;
    const e = c.itemsById.get(l.fromId);
    if (!e || e.kind !== "evidence" || seen.has(`${l.kind}:${e.id}`)) continue;
    seen.add(`${l.kind}:${e.id}`);
    (l.kind === "supports" ? evFor : evAgainst).push(evidenceView(c, e));
  }
  const oldestFirst = (a: EvidenceView, b: EvidenceView) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1);
  evFor.sort(oldestFirst);
  evAgainst.sort(oldestFirst);

  const stances: StanceView[] = d.agreement
    .slice()
    .sort((a, b) => c.order.indexOf(a.personId) - c.order.indexOf(b.personId))
    .map((a) => {
      const person = c.actor({ personId: a.personId, agentId: a.agentId ?? null });
      const name = c.person(a.personId).name;
      return {
        person,
        stance: a.stance,
        word: STANCE_WORD[a.stance],
        text: `${name} ${STANCE_WORD[a.stance]}${person.ai ? ` via ${person.ai.vendor}` : ""}`,
        ...(a.note ? { note: a.note } : {}),
      };
    });
  const mine = d.agreement.find((a) => a.personId === c.viewer.id)?.stance ?? null;

  const promises = c.items
    .filter((i): i is CheckItem => i.kind === "check" && i.decisionId === d.id)
    .map((ch) => ({ ...promiseOf(ch), owner: c.person(ch.ownerPersonId).name }))
    .sort((a, b) => (a.done === b.done ? (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0) : a.done ? 1 : -1));

  let reopen: ReopenRequestView | undefined;
  if (reopening && req) {
    const evidence = req.evidenceIds
      .map((id) => c.itemsById.get(id))
      .filter((e): e is EvidenceItem => !!e && e.kind === "evidence")
      .map((e) => evidenceView(c, e));
    reopen = {
      since: req.since,
      evidence,
      waitingOn: req.waitingOn.map((id) => ({ personId: id, name: c.person(id).name })),
      keptBy: req.kept.map((k) => ({ personId: k.personId, name: c.person(k.personId).name, text: c.actor({ personId: k.personId, agentId: k.agentId ?? null }).text })),
      waitingOnYou: req.waitingOn.includes(c.viewer.id),
      youKept: req.kept.some((k) => k.personId === c.viewer.id),
    };
  }

  const decider = d.status === "decided" ? c.deciders.get(d.id) : undefined;
  const decidedBy = decider ? c.actor(decider) : undefined;
  const waitingOnYou = group === "open" ? !d.agreement.some((a) => a.personId === c.viewer.id) : group === "reopen" ? !!reopen?.waitingOnYou : false;
  const status = reopening ? "rethink proposed" : d.status;
  // A person recording an outcome writes the reason right after deciding, so it is their first words from then on.
  const isReason = (m: MessageItem) => isDecisionReason(d, decider, m);
  return {
    id: d.id,
    ref: itemRef(d),
    number: d.number,
    title: d.title,
    group,
    status: d.status,
    statusLabel: statusLabel(status),
    proposedBy: c.actor(d.author),
    createdAt: d.createdAt,
    ...(d.decidedAt ? { decidedAt: d.decidedAt } : {}),
    ...(d.reopenedAt ? { reopenedAt: d.reopenedAt } : {}),
    ...(decidedBy ? { decidedBy } : {}),
    options: d.options.map((o) => ({
      id: o.id,
      title: o.title,
      summary: o.summary,
      chosen: o.id === d.chosenOptionId,
      ...(o.cut ? { cut: { reason: o.cut.reason } } : {}),
    })),
    promises,
    notes: c.items
      .filter((i): i is MessageItem => i.kind === "message" && i.parentId === d.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => ({ id: m.id, by: c.actor(m.author), body: m.body, ...(isReason(m) ? { why: true as const } : {}) })),
    evidence: { for: evFor, against: evAgainst },
    stances,
    mine,
    waitingOnYou,
    ...(reopen ? { reopen } : {}),
  };
}

/** Page through the room's events of the given item kinds, oldest first. */
async function allEvents(store: Store, roomId: string, kinds: Array<"decision" | "task">): Promise<Event[]> {
  const out: Event[] = [];
  let after = 0;
  for (;;) {
    const page = await store.timeline({ roomId, kinds, afterSeq: after, limit: 500, order: "asc" });
    out.push(...page);
    if (page.length < 500) return out;
    after = page[page.length - 1]!.seq;
  }
}

async function buildDecisionsFromCtx(c: RoomContext): Promise<DecisionsData> {
  const { store, viewer } = c;
  const decided = c.items.filter((i): i is DecisionItem => i.kind === "decision" && i.status === "decided");
  if (decided.length > 0) {
    for (const e of await allEvents(store, c.room.id, ["decision"])) {
      if (e.type !== "decision.decided") continue;
      for (const it of e.payload.items) if (it.kind === "decision") c.deciders.set(it.id, e.author);
    }
    for (const by of c.deciders.values()) {
      if (c.people.has(by.personId)) continue;
      const p = await store.getPerson(by.personId);
      if (p) c.people.set(by.personId, p);
    }
  }
  const cards = c.items.filter((i): i is DecisionItem => i.kind === "decision").map((d) => decisionCard(c, d));
  const open = cards.filter((x) => x.group === "open").sort(byNewest((x) => x.reopenedAt ?? x.createdAt));
  const reopen = cards.filter((x) => x.group === "reopen").sort(byNewest((x) => x.reopen!.since));
  const settled = cards.filter((x) => x.group === "decided").sort(byNewest((x) => x.decidedAt ?? x.createdAt));

  let log: DecisionLogRow[] | null = null;
  if (isPeopleOnly(c.room)) {
    const r = await decisionLog(store, { type: "person", personId: viewer.id });
    const teams = new Map<string, Team | null>();
    const people = new Map<string, string>();
    const nameOf = async (id: string) => {
      if (!people.has(id)) people.set(id, (await store.getPerson(id))?.name ?? "Someone");
      return people.get(id)!;
    };
    log = [];
    if (r.ok) {
      for (const e of r.value) {
        if (!teams.has(e.room.teamId)) teams.set(e.room.teamId, await store.getTeam(e.room.teamId));
        const team = teams.get(e.room.teamId);
        if (!team) continue;
        log.push({
          ref: e.ref,
          decisionId: e.decisionId,
          title: e.title,
          status: e.status,
          statusLabel: statusLabel(e.status),
          room: { id: e.room.id, name: e.room.name, slug: e.room.slug, teamSlug: team.slug, archived: e.room.archived },
          href: `/t/${team.slug}/r/${e.room.slug}`,
          ...(e.chosenOption ? { chosen: e.chosenOption.title } : {}),
          ...(e.decidedBy ? { decidedBy: await nameOf(e.decidedBy.personId) } : {}),
          ...(e.decidedAt ? { decidedAt: e.decidedAt } : {}),
          changedAt: e.changedAt,
          waitingOnYou: e.waitingOnYou,
          ...(e.raisedBy ? { raisedBy: await nameOf(e.raisedBy.personId) } : {}),
          ...(e.nextRevisit ? { revisit: `Revisit ${shortDate(e.nextRevisit.dueOn, e.nextRevisit.dueOn.slice(0, 4))} if ${e.nextRevisit.condition}` } : {}),
        });
      }
    }
  }

  return {
    ...roomHead(c),
    canAct: c.canAct,
    open,
    reopen,
    decided: settled,
    waitingOnYou: [...open, ...reopen].filter((x) => x.waitingOnYou).length,
    log,
  };
}

export async function buildDecisions(store: Store, teamSlug: string, roomSlug: string, viewer: Person): Promise<DecisionsData | null> {
  const c = await openRoom(store, teamSlug, roomSlug, viewer);
  return c ? buildDecisionsFromCtx(c) : null;
}

// ---------- tasks ----------

const DAY = 86_400_000;

function buildTasksFromCtx(c: RoomContext, now: () => string = () => new Date().toISOString()): TasksData {
  const { viewer } = c;
  const at = now();
  const nowMs = Date.parse(at);
  const age = (from: string) => Math.max(0, Math.floor((nowMs - Date.parse(from)) / DAY));

  const card = (t: TaskItem): TaskCard => {
    const holder = t.claim ? c.actor(t.claim.by) : undefined;
    const stale = isStaleClaim(t, at);
    const holderIsMe = t.claim?.by.personId === viewer.id;
    const about = c.links
      .filter((l) => (l.fromId === t.id || l.toId === t.id) && (l.kind === "implements" || l.kind === "about"))
      .map((l) => c.itemsById.get(l.fromId === t.id ? l.toId : l.fromId))
      .filter((i): i is DecisionItem => !!i && i.kind === "decision")
      .map((d) => ({ id: d.id, ref: itemRef(d), title: d.title }));
    return {
      id: t.id,
      ref: itemRef(t),
      number: t.number,
      title: t.title,
      ...(t.body ? { note: t.body } : {}),
      status: t.status,
      createdBy: c.actor(t.author),
      createdAt: t.createdAt,
      ...(holder ? { holder } : {}),
      ...(t.claim ? { claimedAt: t.claim.at } : {}),
      ...(t.doneAt ? { doneAt: t.doneAt } : {}),
      ageDays: age(t.status === "done" ? t.doneAt! : t.status === "claimed" ? t.claim!.at : t.createdAt),
      stale,
      quietDays: age(t.updatedAt),
      about,
      can: {
        claim: c.canAct && t.status === "open",
        release: c.canAct && t.status === "claimed" && (holderIsMe || stale),
        complete: c.canAct && ((t.status === "claimed" && holderIsMe) || (t.status === "open" && t.author.personId === viewer.id)),
      },
    };
  };

  const tasks = c.items.filter((i): i is TaskItem => i.kind === "task");
  const section = (key: TaskSection["key"], title: string, list: TaskItem[], folded: boolean): TaskSection => ({
    key,
    title,
    count: list.length,
    folded,
    tasks: list.map(card),
  });
  return {
    ...roomHead(c),
    canAct: c.canAct,
    sections: [
      section("unclaimed", "Open", tasks.filter((t) => t.status === "open").sort((a, b) => a.createdAt.localeCompare(b.createdAt)), false),
      section("progress", "In progress", tasks.filter((t) => t.status === "claimed").sort((a, b) => (a.claim!.at < b.claim!.at ? -1 : a.claim!.at > b.claim!.at ? 1 : a.number - b.number)), false),
      section("done", "Done", tasks.filter((t) => t.status === "done").sort((a, b) => (a.doneAt! < b.doneAt! ? 1 : a.doneAt! > b.doneAt! ? -1 : b.number - a.number)), true),
    ],
  };
}

export async function buildTasks(
  store: Store,
  teamSlug: string,
  roomSlug: string,
  viewer: Person,
  now: () => string = () => new Date().toISOString(),
): Promise<TasksData | null> {
  const c = await openRoom(store, teamSlug, roomSlug, viewer);
  return c ? buildTasksFromCtx(c, now) : null;
}

// ---------- messages ----------

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Split a message body into text and @mentions of room members. Matches full names, and first names that are unique. */
export function parseMentions(body: string, members: readonly Person[], viewerId: string): BodyPart[] {
  const alias = new Map<string, string>();
  const first = new Map<string, string[]>();
  for (const m of members) {
    alias.set(m.name.trim().toLowerCase(), m.id);
    const f = m.name.trim().split(/\s+/)[0]!.toLowerCase();
    first.set(f, [...(first.get(f) ?? []), m.id]);
  }
  for (const [f, ids] of first) if (ids.length === 1 && !alias.has(f)) alias.set(f, ids[0]!);
  const names = [...alias.keys()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return [{ t: "text", text: body }];
  const re = new RegExp(`@(${names.map(escapeRe).join("|")})(?![\\p{L}\\p{N}_])`, "giu");
  const parts: BodyPart[] = [];
  let last = 0;
  for (const m of body.matchAll(re)) {
    const idx = m.index!;
    if (idx > 0 && /[\p{L}\p{N}_]/u.test(body[idx - 1]!)) continue; // part of an email address or word
    if (idx > last) parts.push({ t: "text", text: body.slice(last, idx) });
    const personId = alias.get(m[1]!.toLowerCase())!;
    parts.push({ t: "mention", text: m[0], personId, you: personId === viewerId });
    last = idx + m[0].length;
  }
  if (last < body.length) parts.push({ t: "text", text: body.slice(last) });
  return parts.length ? parts : [{ t: "text", text: body }];
}

const SYSTEM_VERBS: Partial<Record<Event["type"], string>> = {
  "task.created": "added",
  "task.claimed": "claimed",
  "task.released": "released",
  "task.completed": "finished",
  "task.reopened": "reopened",
  "decision.created": "opened",
  "decision.decided": "decided",
  "decision.reopened": "reopened",
};

interface Row {
  key: string;
  entry: MessageEntry;
  /** Lowercased text used by the search. */
  haystack: string;
  isPerson: boolean;
  /** Links to a decision or task, or a system line. */
  isItem: boolean;
}

const textOf = (parts: BodyPart[]) => parts.map((p) => p.text).join("");

async function buildMessagesFromCtx(c: RoomContext, q: MessagesQuery = {}): Promise<MessagesData> {
  const { store, viewer } = c;
  const myAgentIds = new Set([...c.agents.values()].filter((a) => a.personId === viewer.id).map((a) => a.id));

  const refFor = (id: string): ItemRef | null => {
    const i = c.itemsById.get(id);
    return i ? toItemRef(i) : null;
  };

  const rows: Row[] = [];
  for (const m of c.items.filter((i): i is MessageItem => i.kind === "message")) {
    const author = c.actor(m.author);
    const parts = parseMentions(m.body, c.members, viewer.id);
    const parentItem = m.parentId ? c.itemsById.get(m.parentId) : undefined;
    const parent: MessageEntry["parent"] = parentItem
      ? {
          id: parentItem.id,
          ref: itemRef(parentItem),
          kind: parentItem.kind,
          excerpt: parentItem.kind === "message" ? clip(parentItem.body) : itemTitle(parentItem),
          author: c.person(parentItem.author.personId).name,
        }
      : undefined;
    const linked = c.links
      .filter((l) => l.fromId === m.id || l.toId === m.id)
      .map((l) => refFor(l.fromId === m.id ? l.toId : l.fromId))
      .filter((r): r is ItemRef => !!r);
    const items = [...new Map(linked.map((r) => [r.id, r])).values()];
    let to: string | undefined;
    if (m.to?.personId) to = c.person(m.to.personId).name;
    else if (m.to?.agentId) {
      const a = c.agents.get(m.to.agentId);
      to = a ? c.actor({ personId: a.personId, agentId: a.id }).text : "an AI";
    }
    const toYou = m.to?.personId === viewer.id || (!!m.to?.agentId && myAgentIds.has(m.to.agentId));
    const mentionsYou = toYou || parts.some((p) => p.t === "mention" && p.you);
    const entry: MessageEntry = {
      id: m.id,
      type: "message",
      at: m.createdAt,
      author,
      body: parts,
      ...(to ? { to } : {}),
      mentionsYou,
      ...(parent ? { parent } : {}),
      items,
    };
    const isItem = items.some((r) => r.kind === "decision" || r.kind === "task") || (!!parentItem && (parentItem.kind === "decision" || parentItem.kind === "task"));
    rows.push({
      key: `${m.createdAt}|${m.id}`,
      entry,
      haystack: [textOf(parts), author.text, to ?? "", parent?.excerpt ?? "", ...items.map((r) => `${r.ref} ${r.title}`)].join("\n").toLowerCase(),
      isPerson: !m.author.agentId,
      isItem,
    });
  }
  for (const e of await allEvents(store, c.room.id, ["decision", "task"])) {
    const verb = SYSTEM_VERBS[e.type];
    const item = e.payload.items[0];
    if (!verb || !item || (item.kind !== "task" && item.kind !== "decision")) continue;
    const who = c.actor(e.author);
    const sentence = `${who.text} ${verb} ${itemRef(item)}: ${item.title}`;
    const id = `ev:${e.id}`;
    rows.push({
      key: `${e.at}|${id}`,
      entry: { id, type: "system", at: e.at, author: null, body: [{ t: "text", text: sentence }], mentionsYou: false, items: [toItemRef(item)] },
      haystack: sentence.toLowerCase(),
      isPerson: false,
      isItem: true,
    });
  }
  rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  const words = (q.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const textMatch = (r: Row) => words.every((w) => r.haystack.includes(w));
  const passes: Record<MessageFilter, (r: Row) => boolean> = {
    all: () => true,
    people: (r) => r.isPerson,
    items: (r) => r.isItem,
    mentions: (r) => r.entry.mentionsYou,
  };
  const searched = rows.filter(textMatch);
  const counts = {
    all: searched.length,
    people: searched.filter(passes.people).length,
    items: searched.filter(passes.items).length,
    mentions: searched.filter(passes.mentions).length,
  };
  const filter: MessageFilter = q.filter && q.filter in passes ? q.filter : "all";
  const list = searched.filter(passes[filter]);

  const size = MESSAGE_PAGE_SIZE;
  let start: number;
  let end: number;
  // `jump` is a bare UTC date, or an instant (the viewer's local midnight) as an ISO string.
  const jumpAt = q.jump && /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(q.jump) && !Number.isNaN(Date.parse(q.jump)) ? q.jump : null;
  if (jumpAt) {
    const bare = jumpAt.length === 10;
    const i = list.findIndex((r) => (bare ? r.entry.at.slice(0, 10) : r.entry.at) >= jumpAt);
    start = i === -1 ? Math.max(0, list.length - size) : i;
    end = Math.min(list.length, start + size);
  } else if (q.before) {
    const i = list.findIndex((r) => r.key >= q.before!);
    end = i === -1 ? list.length : i;
    start = Math.max(0, end - size);
  } else if (q.after) {
    const i = list.findIndex((r) => r.key > q.after!);
    start = i === -1 ? list.length : i;
    end = Math.min(list.length, start + size);
  } else {
    end = list.length;
    start = Math.max(0, end - size);
  }
  const windowRows = list.slice(start, end);

  return {
    ...roomHead(c),
    canPost: c.canAct,
    query: { q: q.q ?? "", filter, before: q.before ?? null, after: q.after ?? null, jump: q.jump ?? null },
    entries: windowRows.map((r) => r.entry),
    pageSize: size,
    nextBefore: windowRows.length > 0 && start > 0 ? windowRows[0]!.key : null,
    nextAfter: windowRows.length > 0 && end < list.length ? windowRows[windowRows.length - 1]!.key : null,
    total: counts[filter],
    counts,
    people: c.members.map((m) => ({ personId: m.id, name: m.name })),
  };
}

export async function buildMessages(
  store: Store,
  teamSlug: string,
  roomSlug: string,
  viewer: Person,
  q: MessagesQuery = {},
): Promise<MessagesData | null> {
  const c = await openRoom(store, teamSlug, roomSlug, viewer);
  return c ? buildMessagesFromCtx(c, q) : null;
}

/** Build all three room views from a single room context load. */
export async function buildRoomViews(
  store: Store,
  teamSlug: string,
  roomSlug: string,
  viewer: Person,
  now: () => string = () => new Date().toISOString(),
): Promise<{ decisions: DecisionsData; tasks: TasksData; messages: MessagesData } | null> {
  const c = await openRoom(store, teamSlug, roomSlug, viewer);
  if (!c) return null;
  const [decisions, tasks, messages] = await Promise.all([
    buildDecisionsFromCtx(c),
    Promise.resolve(buildTasksFromCtx(c, now)),
    buildMessagesFromCtx(c, {}),
  ]);
  return { decisions, tasks, messages };
}
