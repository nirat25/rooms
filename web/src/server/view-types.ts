// Contract for the three room views (wave 3). Plain data only: every value is JSON-safe,
// so server components can pass it to client components. Additions only after the first commit.

/** A person, and the AI that acted for them when there is one. `text` is the display form: "Sam" or "Sam · Cursor". */
export interface Actor {
  personId: string;
  name: string;
  initials: string;
  /** 1..12, stable per person (same rule as the hallway discs). */
  colorIndex: number;
  /** Set when an AI wrote or acted. `vendor` is the display name ("Cursor"); `label` and `machine` come from the AI's token. */
  ai?: { vendor: string; label: string; machine: string };
  text: string;
}

export type Stance = "agrees" | "concern" | "disagrees";

export interface StanceView {
  person: Actor;
  stance: Stance;
  /** The stance in words: "agreed", "has a concern", "disagrees". */
  word: string;
  /** "Dev agreed", or "Dev agreed via Claude Code" when an AI set it for them (then `person.ai` is set too). */
  text: string;
  note?: string;
}

export interface EvidenceView {
  id: string;
  ref: string;
  subtype: "quote" | "claim" | "assumption" | "risk" | "question";
  body: string;
  quote?: string;
  source?: { label: string; url?: string };
  by: Actor;
  at: string;
}

export interface PromiseView {
  id: string;
  /** "Rethink if churn passes 4% · now 4.6%" (a result was posted and the condition was not met), or "Revisit 26 Feb if testers get lost". */
  text: string;
  dueOn: string;
  /** True when a result was posted and the condition was not met. */
  bad: boolean;
  /** A result was posted. */
  done: boolean;
  /** Who promised to look: the check's owner. */
  owner: string;
}

/** A challenge to a decided decision (evidence that contradicts it). */
export interface ReopenRequestView {
  since: string;
  /** The challenging evidence. */
  evidence: EvidenceView[];
  /** Room members who have not answered. Challengers count as answered. */
  waitingOn: Array<{ personId: string; name: string }>;
  /** Members who chose to keep the decision. */
  keptBy: Array<{ personId: string; name: string; text: string }>;
  /** The viewer is a room member who has not answered. */
  waitingOnYou: boolean;
  youKept: boolean;
}

export interface DecisionCard {
  id: string;
  ref: string;
  number: number;
  title: string;
  /** Where the card belongs: "open" (open or reopened), "reopen" (decided and challenged), "decided". */
  group: "open" | "reopen" | "decided";
  status: "open" | "decided" | "reopened";
  /** Words for the status: "Open", "Reopened", "Decided", "Rethink proposed". */
  statusLabel: string;
  proposedBy: Actor;
  createdAt: string;
  decidedAt?: string;
  reopenedAt?: string;
  decidedBy?: Actor;
  options: Array<{ id: string; title: string; summary: string; chosen: boolean; cut?: { reason: string } }>;
  promises: PromiseView[];
  evidence: { for: EvidenceView[]; against: EvidenceView[] };
  stances: StanceView[];
  /** The viewer's own stance. Null is "Not yet". */
  mine: Stance | null;
  /** Comments on the decision, oldest first: its context, then reasons. */
  notes: { id: string; by: Actor; body: string; /** The reason given when the outcome was recorded. */ why?: true }[];
  /** Open decision with no stance from the viewer. Never true for a decided one. */
  waitingOnYou: boolean;
  reopen?: ReopenRequestView;
}

/** One row of the cross-room decision log (people-only rooms). */
export interface DecisionLogRow {
  ref: string;
  decisionId: string;
  title: string;
  /** "Open", "Decided", "Reopened" or "Rethink proposed". */
  statusLabel: string;
  status: "open" | "decided" | "reopened" | "rethink proposed";
  room: { id: string; name: string; slug: string; teamSlug: string; archived: boolean };
  /** Link to the room. */
  href: string;
  chosen?: string;
  decidedBy?: string;
  decidedAt?: string;
  changedAt: string;
  /** The viewer owes an answer here (a stance, or an answer to a reopen request). Works across rooms. */
  waitingOnYou: boolean;
  /** For a rethink proposed: who raised the challenge, by name. */
  raisedBy?: string;
  /** The next revisit promise, in words. */
  revisit?: string;
}

export interface DecisionsData {
  team: { slug: string; name: string };
  room: { id: string; slug: string; name: string; peopleOnly: boolean };
  viewer: { personId: string; name: string; initials: string; colorIndex: number };
  /** False when the room is archived: show everything, offer no actions. */
  canAct: boolean;
  /** Open and reopened decisions, newest first. */
  open: DecisionCard[];
  /** Decided and challenged, newest challenge first. */
  reopen: DecisionCard[];
  /** Settled, newest first. */
  decided: DecisionCard[];
  /** How many decisions or reopen requests wait on the viewer. */
  waitingOnYou: number;
  /** Set only for a people-only room: decisions across every room the viewer is in, newest change first. */
  log: DecisionLogRow[] | null;
}

export interface TaskCard {
  id: string;
  ref: string;
  number: number;
  title: string;
  note?: string;
  status: "open" | "claimed" | "done";
  createdBy: Actor;
  createdAt: string;
  /** Present when claimed, and when done after a claim. */
  holder?: Actor;
  claimedAt?: string;
  doneAt?: string;
  /** Days since the task was created (open), claimed (in progress) or finished (done). */
  ageDays: number;
  /** Claimed and older than the stale limit: anyone may release it. */
  stale: boolean;
  /** Days since the task last changed. */
  quietDays: number;
  /** Decisions this task implements or is about. */
  about: Array<{ id: string; ref: string; title: string }>;
  can: { claim: boolean; release: boolean; complete: boolean };
}

export interface TaskSection {
  key: "unclaimed" | "progress" | "done";
  /** "Open", "In progress", "Done". */
  title: string;
  count: number;
  /** The section starts folded (Done). */
  folded: boolean;
  tasks: TaskCard[];
}

export interface TasksData {
  team: { slug: string; name: string };
  room: { id: string; slug: string; name: string; peopleOnly: boolean };
  viewer: { personId: string; name: string; initials: string; colorIndex: number };
  canAct: boolean;
  /** Always three sections in this order: unclaimed, progress, done. */
  sections: TaskSection[];
}

export type MessageFilter = "all" | "people" | "items" | "mentions";

/** A piece of message text. Mentions are marked; `you` is true when the mention is the viewer. */
export type BodyPart = { t: "text"; text: string } | { t: "mention"; text: string; personId: string; you: boolean };

export interface ItemRef {
  id: string;
  ref: string;
  kind: "message" | "task" | "evidence" | "decision" | "check";
  title: string;
}

export interface MessageEntry {
  /** Message id, or "ev:<event id>" for a system line. */
  id: string;
  type: "message" | "system";
  at: string;
  /** The person (and AI) for a message. Null for a system line. */
  author: Actor | null;
  /** Message body as parts; for a system line, the sentence ("Dev decided D-2: Annual"). */
  body: BodyPart[];
  /** Who the message addresses: a person, or an AI of theirs. */
  to?: string;
  mentionsYou: boolean;
  /** What this message is a reply to (a message or any item). */
  parent?: { id: string; ref: string; kind: ItemRef["kind"]; excerpt: string; /** Name of the person who wrote the parent. */ author?: string };
  /** Items this entry links to (a system line points at its decision or task). */
  items: ItemRef[];
}

export interface MessagesData {
  team: { slug: string; name: string };
  room: { id: string; slug: string; name: string; peopleOnly: boolean };
  viewer: { personId: string; name: string; initials: string; colorIndex: number };
  canPost: boolean;
  /** Echo of the request. */
  query: { q: string; filter: MessageFilter; before: string | null; after: string | null; jump: string | null };
  /** Oldest first, so the newest is last. At most `pageSize`. */
  entries: MessageEntry[];
  pageSize: number;
  /** Pass as `before` to load the page of older entries. Null when there are none. */
  nextBefore: string | null;
  /** Pass as `after` to load newer entries (after a date jump). Null at the newest end. */
  nextAfter: string | null;
  /** Entries matching the query and filter, over all pages. */
  total: number;
  /** Counts for the filter menu, ignoring the filter itself but honouring the text query. */
  counts: Record<MessageFilter, number>;
  /** People in the team, for mention suggestions. */
  people: Array<{ personId: string; name: string }>;
}

export interface MessagesQuery {
  q?: string;
  filter?: MessageFilter;
  /** Cursor from `nextBefore`. */
  before?: string;
  /** Cursor from `nextAfter`. */
  after?: string;
  /** A date, YYYY-MM-DD: show the page that starts at the first entry on or after it. */
  jump?: string;
}
