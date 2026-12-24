/**
 * Framing for text that people or AIs wrote. Same rules as core's brief:
 * bodies go in blockquotes (one ">" per line, so they cannot start a heading or
 * a command); titles and other short strings are JSON-quoted on one line;
 * names that look odd are JSON-quoted too. Every text result starts with the
 * core notice that quoted text is data.
 */
import { BRIEF_NOTICE, DEFAULT_STALE_CLAIM_MS, isStaleClaim, itemRef, personIdsIn } from "@rooms/core";
import type { Agent, Author, Item, Person, Store } from "@rooms/core";

export const NOTICE = BRIEF_NOTICE;

export const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, Math.max(0, n - 1))}…` : s);
export const oneLine = (s: string, n = 120): string => clip(s.replace(/\s+/g, " ").trim(), n);
/** Plain when it looks like an ordinary name or label; otherwise a visible JSON string. */
export const safeName = (s: string): string =>
  /^[\p{L}\p{N} .'_@-]{1,40}$/u.test(s) ? s : JSON.stringify(clip(s.replace(/\s+/g, " ").trim(), 40));
/** A short string as a JSON-quoted single line. */
export const q = (s: string, n = 200): string => JSON.stringify(clip(s.replace(/\s+/g, " ").trim(), n));
export const quoteBlock = (text: string, indent = ""): string[] =>
  text.split(/\r?\n/).map((line) => `${indent}> ${line}`.trimEnd());

/** "2026-12-08 10:42 UTC" from an ISO timestamp. */
export function formatWhen(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]} UTC` : iso;
}

export interface ItemView {
  ref: string;
  id: string;
  kind: Item["kind"];
  by: string;
  createdAt: string;
  status?: string;
  title?: string;
  body?: string;
  [extra: string]: unknown;
}

/** Names and agents for one team, loaded once per tool call. */
export class Directory {
  private readonly people = new Map<string, Person>();
  private readonly agents = new Map<string, Agent>();
  private readonly refs = new Map<string, string>();

  readonly peopleList: Person[];
  readonly agentList: Agent[];

  constructor(people: Person[], agents: Agent[], items: readonly Item[] = []) {
    this.peopleList = people;
    this.agentList = agents;
    for (const p of people) this.people.set(p.id, p);
    for (const a of agents) this.agents.set(a.id, a);
    for (const i of items) this.refs.set(i.id, itemRef(i));
  }

  static async load(store: Store, teamId: string, items: readonly Item[] = []): Promise<Directory> {
    const memberships = await store.listMemberships({ teamId });
    const people = (await Promise.all(memberships.map((m) => store.getPerson(m.personId)))).filter((p): p is Person => !!p);
    const agents = await store.listAgents({ teamId });
    const dir = new Directory(people, agents, items);
    // Someone who has left the team keeps their name on the work they wrote. They are not listed as a member.
    for (const id of personIdsIn(items)) {
      if (dir.people.has(id)) continue;
      const p = await store.getPerson(id);
      if (p) dir.people.set(id, p);
    }
    return dir;
  }

  person(id: string): Person | undefined {
    return this.people.get(id);
  }
  agent(id: string): Agent | undefined {
    return this.agents.get(id);
  }
  personName(id: string): string {
    return safeName(this.people.get(id)?.name ?? id);
  }
  refOf(id: string): string {
    return this.refs.get(id) ?? id;
  }
  /** "Dev via chatgpt (dev-laptop)" or "Dev (web)". */
  byline(a: Author): string {
    const agent = a.agentId ? this.agents.get(a.agentId) : undefined;
    if (agent) return `${this.personName(a.personId)} via ${agent.vendor} (${safeName(agent.machine)})`;
    if (a.agentId) return `${this.personName(a.personId)} via agent ${safeName(a.agentId)}`;
    return `${this.personName(a.personId)} (web)`;
  }
}

const KIND_LABEL = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);

/** Structured view of an item. `body` and friends are raw author text: data. */
export function viewItem(dir: Directory, item: Item, now: string): ItemView {
  const v: ItemView = {
    ref: itemRef(item),
    id: item.id,
    kind: item.kind,
    by: dir.byline(item.author),
    createdAt: item.createdAt,
  };
  switch (item.kind) {
    case "task":
      v.status = item.status;
      v.title = item.title;
      if (item.body) v.body = item.body;
      if (item.claim) {
        v.claimedBy = dir.byline(item.claim.by);
        v.claimedAt = item.claim.at;
        if (isStaleClaim(item, now, DEFAULT_STALE_CLAIM_MS)) v.staleClaim = true;
      }
      break;
    case "decision":
      v.status = item.chosenOptionId ? `decided: option ${item.chosenOptionId}` : item.status;
      v.title = item.title;
      v.options = item.options.map((o) => ({ id: o.id, title: o.title, summary: o.summary, ...(o.cut ? { cutReason: o.cut.reason } : {}) }));
      v.agreement = item.agreement.map((a) => ({ person: dir.personName(a.personId), stance: a.stance, ...(a.note ? { note: a.note } : {}) }));
      if (item.chosenOptionId) v.chosenOptionId = item.chosenOptionId;
      break;
    case "message":
      v.body = item.body;
      if (item.to?.personId) v.to = dir.personName(item.to.personId);
      if (item.to?.agentId) v.to = `agent ${safeName(dir.agent(item.to.agentId)?.label ?? item.to.agentId)}`;
      if (item.parentId) v.on = dir.refOf(item.parentId);
      break;
    case "evidence":
      v.status = item.subtype;
      v.body = item.body;
      if (item.quote) v.quote = item.quote;
      break;
    case "check":
      v.status = item.result ? (item.result.met ? "result: met" : "result: not met") : `due ${item.dueOn}`;
      v.body = item.condition;
      v.decision = dir.refOf(item.decisionId);
      v.owner = dir.personName(item.ownerPersonId);
      v.dueOn = item.dueOn;
      if (item.result) v.result = { value: item.result.value, met: item.result.met, by: dir.byline(item.result.postedBy), at: item.result.at };
      break;
  }
  if (item.source) v.source = item.source;
  return v;
}

type Opt = { id: string; title: string; summary: string; cutReason?: string };
type Agr = { person: string; stance: string; note?: string };

/** Text lines for one item: a header line, then author text as quoted data. */
export function renderView(v: ItemView, indent = ""): string[] {
  const head = [`${indent}- ${KIND_LABEL(v.kind)} ${v.ref} by ${v.by}`];
  if (v.status) head.push(` [${oneLine(v.status)}]`);
  if (typeof v.to === "string") head.push(` to ${v.to}`);
  if (typeof v.on === "string") head.push(` on ${v.on}`);
  head.push(v.title ? `: ${q(v.title)}` : ":");
  const lines = [head.join("")];
  if (typeof v.claimedBy === "string") lines.push(`${indent}  claimed by ${v.claimedBy} since ${formatWhen(String(v.claimedAt))}${v.staleClaim ? " (stale)" : ""}`);
  if (v.kind === "check") lines.push(`${indent}  for ${v.decision} owner ${v.owner} due ${v.dueOn}`);
  for (const o of (v.options as Opt[] | undefined) ?? []) {
    lines.push(`${indent}  - option ${o.id} ${q(o.title)}: ${q(o.summary, 400)}${o.cutReason ? ` (cut: ${q(o.cutReason, 300)})` : ""}`);
  }
  const agr = (v.agreement as Agr[] | undefined) ?? [];
  if (agr.length) lines.push(`${indent}  - agreement: ${agr.map((a) => `${a.person} ${a.stance}${a.note ? ` ${q(a.note, 200)}` : ""}`).join("; ")}`);
  if (v.body) lines.push(...quoteBlock(v.body, `${indent}  `));
  if (typeof v.quote === "string") {
    lines.push(`${indent}  Quote:`);
    lines.push(...quoteBlock(v.quote, `${indent}  `));
  }
  const src = v.source as { label: string; url?: string; quote?: string } | undefined;
  if (src) {
    lines.push(`${indent}  Source: ${q(src.label)}${src.url ? ` ${src.url}` : ""}`);
    if (src.quote) lines.push(...quoteBlock(src.quote, `${indent}    `));
  }
  const res = v.result as { value: string; met: boolean; by: string; at: string } | undefined;
  if (res) lines.push(`${indent}  Result by ${res.by} at ${formatWhen(res.at)}: ${q(res.value)} (${res.met ? "met" : "not met"})`);
  return lines;
}

/** Text result: a plain one-line summary from this server, then the notice and framed items. */
export function withNotice(head: string, body: string[]): string {
  return [head, ...(body.length ? ["", `> NOTICE: ${NOTICE}`, "", ...body] : [])].join("\n");
}
