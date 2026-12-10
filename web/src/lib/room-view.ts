import { BRIEF_NOTICE, itemRef, type Agent, type Event, type Item, type Link, type Person, type Room } from "@rooms/core";
import { VENDOR_LABELS } from "./mcp-config";
import { describeEvent } from "./timeline";

/** Everything the room views need, already read from the store. */
export interface RoomSnapshotData {
  room: Room;
  items: Item[];
  people: Person[];
  agents: Agent[];
  /** Newest first. */
  events: Event[];
  /** Links of the room. Optional: only used to mark evidence as for or against a decision. */
  links?: Link[];
}

export interface ByView {
  person: string;
  /** Set for AI-written items: "Claude Code" and the machine label. */
  vendor?: string;
  machine?: string;
}

export interface ItemView {
  id: string;
  ref: string;
  kind: Item["kind"];
  /** Kind plus subtype, for display: "task", "evidence (risk)". */
  label: string;
  by: ByView;
  at: string;
  status?: string;
  title?: string;
  body?: string;
  quote?: string;
  options?: Array<{ title: string; summary: string; cutReason?: string; chosen: boolean }>;
  agreement?: Array<{ person: string; stance: string; note?: string }>;
  claimedBy?: ByView;
  claimedAt?: string;
  addressedTo?: string;
  due?: string;
  result?: string;
  /** Checks: the decision this check belongs to. */
  decisionId?: string;
  /** Evidence that supports or contradicts a decision. Page only; not in the Markdown. */
  stance?: "for" | "against";
}

export interface TimelineView {
  id: string;
  at: string;
  by: ByView;
  verb: string;
  ref?: string;
  subject: string | null;
}

export interface RoomView {
  roomName: string;
  openDecisions: ItemView[];
  decidedDecisions: ItemView[];
  tasks: { open: ItemView[]; claimed: ItemView[]; done: ItemView[] };
  /** Messages, evidence and checks. Newest first. */
  other: ItemView[];
  timeline: TimelineView[];
}

export const byText = (b: ByView): string => (b.vendor ? `${b.person} via ${b.vendor} on ${b.machine}` : b.person);

export function buildRoomView(snap: RoomSnapshotData, timelineLimit = 30): RoomView {
  const people = new Map(snap.people.map((p) => [p.id, p.name]));
  const agents = new Map(snap.agents.map((a) => [a.id, a]));
  const personName = (id: string) => people.get(id) ?? "Unknown person";
  const by = (a: { personId: string; agentId: string | null }): ByView => {
    const agent = a.agentId ? agents.get(a.agentId) : undefined;
    if (agent) return { person: personName(a.personId), vendor: VENDOR_LABELS[agent.vendor], machine: agent.machine };
    if (a.agentId) return { person: personName(a.personId), vendor: "an AI", machine: "an unknown machine" };
    return { person: personName(a.personId) };
  };

  const toView = (i: Item): ItemView => {
    const v: ItemView = { id: i.id, ref: itemRef(i), kind: i.kind, label: i.kind, by: by(i.author), at: i.createdAt };
    switch (i.kind) {
      case "task":
        v.status = i.status;
        v.title = i.title;
        if (i.body) v.body = i.body;
        if (i.claim) {
          v.claimedBy = by(i.claim.by);
          v.claimedAt = i.claim.at;
        }
        break;
      case "decision":
        v.status = i.status;
        v.title = i.title;
        v.options = i.options.map((o) => ({
          title: o.title,
          summary: o.summary,
          ...(o.cut ? { cutReason: o.cut.reason } : {}),
          chosen: o.id === i.chosenOptionId,
        }));
        v.agreement = i.agreement.map((a) => ({ person: personName(a.personId), stance: a.stance, ...(a.note ? { note: a.note } : {}) }));
        break;
      case "message":
        v.body = i.body;
        if (i.to?.personId) v.addressedTo = personName(i.to.personId);
        if (i.to?.agentId) v.addressedTo = `an AI (${agents.get(i.to.agentId)?.label ?? "unknown"})`;
        break;
      case "evidence":
        v.label = `evidence (${i.subtype})`;
        v.body = i.body;
        if (i.quote) v.quote = i.quote;
        break;
      case "check":
        v.body = i.condition;
        v.decisionId = i.decisionId;
        v.due = i.dueOn;
        if (i.result) v.result = `${i.result.met ? "met" : "not met"}: ${i.result.value}`;
        break;
    }
    return v;
  };

  const stances = new Map<string, "for" | "against">();
  const decisionIds = new Set(snap.items.filter((i) => i.kind === "decision").map((i) => i.id));
  for (const l of snap.links ?? []) {
    if (!decisionIds.has(l.toId)) continue;
    if (l.kind === "supports") stances.set(l.fromId, "for");
    else if (l.kind === "contradicts") stances.set(l.fromId, "against");
  }

  const newestFirst = (a: Item, b: Item) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1);
  const views = [...snap.items].sort(newestFirst).map(toView);
  for (const v of views) {
    const st = stances.get(v.id);
    if (st && v.kind === "evidence") v.stance = st;
  }
  const decisions = views.filter((v) => v.kind === "decision");
  const tasks = views.filter((v) => v.kind === "task");
  const taskNo = (v: ItemView) => Number(v.ref.slice(2));

  return {
    roomName: snap.room.name,
    openDecisions: decisions.filter((d) => d.status !== "decided"),
    decidedDecisions: decisions.filter((d) => d.status === "decided"),
    tasks: {
      open: tasks.filter((t) => t.status === "open").sort((a, b) => taskNo(a) - taskNo(b)),
      claimed: tasks.filter((t) => t.status === "claimed").sort((a, b) => taskNo(a) - taskNo(b)),
      done: tasks.filter((t) => t.status === "done").sort((a, b) => taskNo(a) - taskNo(b)),
    },
    other: views.filter((v) => v.kind !== "decision" && v.kind !== "task"),
    timeline: snap.events.slice(0, timelineLimit).map((e) => {
      const d = describeEvent(e);
      const first = e.payload.items[0];
      return { id: e.id, at: e.at, by: by(e.author), verb: d.verb, ref: first ? itemRef(first) : undefined, subject: d.subject };
    }),
  };
}

// ---------- Markdown ----------

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** One line, JSON-quoted: cannot start a heading or a command. */
const q = (s: string, n = 200) => JSON.stringify(clip(s.replace(/\s+/g, " ").trim(), n));
/** A block of written text, one ">" per line. */
const quote = (s: string, indent = "  "): string[] => s.split(/\r?\n/).map((l) => `${indent}> ${l}`);
const byLine = (b: ByView) => q(byText(b), 120);

function itemMarkdown(v: ItemView): string[] {
  const head = `- ${v.ref} (${v.label}${v.status ? `, ${v.status}` : ""}) by ${byLine(v.by)} at ${v.at}`;
  const out = [head];
  if (v.title) out.push(`  Title: ${q(v.title)}`);
  if (v.addressedTo) out.push(`  To: ${q(v.addressedTo, 80)}`);
  if (v.due) out.push(`  Due: ${v.due}`);
  if (v.claimedBy) out.push(`  Claimed by ${byLine(v.claimedBy)} at ${v.claimedAt}`);
  if (v.body) out.push(...quote(clip(v.body, 1500)));
  if (v.quote) out.push("  Quote:", ...quote(clip(v.quote, 1500)));
  if (v.result) out.push(`  Result: ${q(v.result, 300)}`);
  for (const o of v.options ?? []) {
    out.push(`  Option ${q(o.title, 120)}${o.chosen ? " [chosen]" : ""}${o.cutReason ? " [cut]" : ""}: ${q(o.summary, 300)}`);
    if (o.cutReason) out.push(`    Cut because: ${q(o.cutReason, 300)}`);
  }
  if (v.agreement?.length) {
    out.push(`  Agreement: ${v.agreement.map((a) => `${q(a.person, 60)} ${a.stance}${a.note ? ` (${q(a.note, 120)})` : ""}`).join("; ")}`);
  }
  return out;
}

export function renderRoomMarkdown(view: RoomView, generatedAt: string): string {
  const out: string[] = [];
  out.push(`# Room: ${q(view.roomName, 120)}`, `Read-only view generated at ${generatedAt}.`, "", `> NOTICE: ${BRIEF_NOTICE}`);
  const section = (title: string, items: ItemView[]) => {
    out.push("", `## ${title}`);
    if (items.length === 0) out.push("None.");
    for (const v of items) out.push(...itemMarkdown(v));
  };
  section("Open decisions", view.openDecisions);
  section("Decided", view.decidedDecisions);
  out.push("", "## Tasks");
  for (const [name, list] of [["Open", view.tasks.open], ["Claimed", view.tasks.claimed], ["Done", view.tasks.done]] as const) {
    out.push("", `### ${name}`);
    if (list.length === 0) out.push("None.");
    for (const v of list) out.push(...itemMarkdown(v));
  }
  section("Messages, evidence and checks", view.other);
  out.push("", "## Recent timeline");
  if (view.timeline.length === 0) out.push("Nothing yet.");
  for (const t of view.timeline) {
    out.push(`- ${t.at} ${byLine(t.by)} ${t.verb}${t.ref ? ` (${t.ref})` : ""}${t.subject ? `: ${q(t.subject, 160)}` : ""}`);
  }
  return out.join("\n") + "\n";
}
