// Writes for the three views. Plain functions over a Store and a person, so tests can run them on the
// memory store. `actions.ts` wraps them as server actions (session, 404 on no access, revalidate).
// Every write goes through core commands, is signed by the person (never an AI), and appends one
// event to the room's log. Core has the final say on who may do what.
import {
  authorizeRoom,
  commands,
  decisions as decisionRules,
  errorText,
  itemRef,
  validateDraft,
  type Author,
  type DecisionItem,
  type Person,
  type Result,
  type Room,
  type Store,
  type TaskItem,
  type Team,
} from "@rooms/core";

export interface Outcome {
  error?: string;
  ok?: string;
  /** The ref of the item this write created (D-3), so the page can open it. */
  ref?: string;
  /** The form input a refusal is about, so the page can show it there. */
  field?: string;
}

export interface RoomWrite {
  store: Store;
  team: Team;
  room: Room;
  author: Author;
}

export type Opened = { kind: "none" } | { kind: "archived" } | ({ kind: "ok" } & RoomWrite);

/** Team, room and the person as author. "none" means the person may not see the room (callers show "not found"). */
export async function openForWrite(store: Store, teamSlug: string, roomSlug: string, person: Person): Promise<Opened> {
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return { kind: "none" };
  const room = await store.getRoomBySlug(team.id, roomSlug);
  if (!room) return { kind: "none" };
  const principal = { type: "person", personId: person.id } as const;
  if (!(await authorizeRoom(store, principal, room.id, "read")).ok) return { kind: "none" };
  const grant = await authorizeRoom(store, principal, room.id, "write");
  if (!grant.ok || !grant.value.author) return { kind: "archived" };
  return { kind: "ok", store, team, room, author: { personId: person.id, agentId: null } };
}

const fail = (r: Result<unknown>): Outcome => ({ error: errorText(r as never) });

async function decisionIn(w: RoomWrite, itemId: string): Promise<DecisionItem | string> {
  const item = itemId ? await w.store.getItem(itemId) : null;
  if (!item || item.roomId !== w.room.id) return "That item is not in this room.";
  return item.kind === "decision" ? item : "That item is not a decision.";
}

async function taskIn(w: RoomWrite, itemId: string): Promise<TaskItem | string> {
  const item = itemId ? await w.store.getItem(itemId) : null;
  if (!item || item.roomId !== w.room.id) return "That item is not in this room.";
  return item.kind === "task" ? item : "That item is not a task.";
}

const ctxOf = (w: RoomWrite, now?: () => string) => ({ store: w.store, ...(now ? { now } : {}) });

export type StanceChoice = "agrees" | "concern" | "clear";

export async function setStance(w: RoomWrite, itemId: string, choice: string, now?: () => string): Promise<Outcome> {
  if (choice !== "agrees" && choice !== "concern" && choice !== "clear") return { error: "Choose Agree, Have a concern or Not yet." };
  const d = await decisionIn(w, itemId);
  if (typeof d === "string") return { error: d };
  if (d.status === "decided") return { error: "This decision is settled. Reopen it to change where you stand." };
  if (choice === "clear") {
    if (!d.agreement.some((a) => a.personId === w.author.personId)) return { ok: "Not yet." };
    const r = await commands.clearAgreement(ctxOf(w, now), d.id, w.author);
    return r.ok ? { ok: "Not yet." } : fail(r);
  }
  const r = await commands.setAgreement(ctxOf(w, now), d.id, w.author, choice);
  return r.ok ? { ok: choice === "agrees" ? "You agreed." : "You have a concern." } : fail(r);
}

export async function respondToReopen(w: RoomWrite, itemId: string, answer: string, now?: () => string): Promise<Outcome> {
  if (answer !== "reopen" && answer !== "keep" && answer !== "undo-keep") return { error: "Choose Reopen or Keep the decision." };
  const d = await decisionIn(w, itemId);
  if (typeof d === "string") return { error: d };
  const members = (await w.store.listRoomMembers(w.room.id)).map((m) => m.personId);
  const req = decisionRules.reopenRequest(d, await w.store.listLinks(w.room.id), members);
  if (answer === "undo-keep") {
    // Only your own keep, and only while the request stands (a reopen clears every keep).
    if (!req) return { error: "That request is closed, so there is nothing to take back." };
    const r = await commands.unkeepDecision(ctxOf(w, now), d.id, w.author);
    return r.ok ? { ok: "You took back your keep." } : fail(r);
  }
  if (!req || !req.open) return { error: "Nobody is asking to reopen this decision." };
  if (answer === "keep") {
    const r = await commands.keepDecision(ctxOf(w, now), d.id, w.author);
    return r.ok ? { ok: "You kept the decision." } : fail(r);
  }
  const r = await commands.reopenDecision(ctxOf(w, now), d.id, w.author);
  return r.ok ? { ok: "The decision is open again." } : fail(r);
}

export async function claimTask(w: RoomWrite, itemId: string, now?: () => string): Promise<Outcome> {
  const t = await taskIn(w, itemId);
  if (typeof t === "string") return { error: t };
  const r = await commands.claimTask(ctxOf(w, now), t.id, w.author);
  return r.ok ? { ok: "You claimed it." } : fail(r);
}

export async function releaseTask(w: RoomWrite, itemId: string, now?: () => string): Promise<Outcome> {
  const t = await taskIn(w, itemId);
  if (typeof t === "string") return { error: t };
  const r = await commands.releaseTask(ctxOf(w, now), t.id, w.author);
  return r.ok ? { ok: "Released." } : fail(r);
}

export async function completeTask(w: RoomWrite, itemId: string, now?: () => string): Promise<Outcome> {
  const t = await taskIn(w, itemId);
  if (typeof t === "string") return { error: t };
  const r = await commands.completeTask(ctxOf(w, now), t.id, w.author);
  return r.ok ? { ok: "Marked done." } : fail(r);
}

/** Post a message. `on` is an item id to reply to or comment on. `to` is a person id (a member of this room). */
export async function postMessage(w: RoomWrite, input: { body: string; on?: string; to?: string }, now?: () => string): Promise<Outcome & { id?: string }> {
  const body = input.body.trim();
  if (!body) return { error: "Write something to post." };
  if (input.on) {
    const target = await w.store.getItem(input.on);
    if (!target || target.roomId !== w.room.id) return { error: "That item is not in this room." };
  }
  if (input.to && !(await w.store.isRoomMember(w.room.id, input.to))) return { error: "That person is not in this room." };
  const r = await commands.postItem(ctxOf(w, now), w.room.id, w.author, {
    kind: "message",
    body,
    ...(input.on ? { parentId: input.on } : {}),
    ...(input.to ? { to: { personId: input.to } } : {}),
  });
  return r.ok ? { ok: "Posted.", id: r.value.item.id } : fail(r);
}

/** A person opens a task. Core validates the lengths. */
export async function openTask(w: RoomWrite, input: { title: string; body?: string }, now?: () => string): Promise<Outcome> {
  const title = input.title.trim();
  const body = (input.body ?? "").trim();
  if (!title) return { error: "Give the task a title.", field: "title" };
  const r = await commands.postItem(ctxOf(w, now), w.room.id, w.author, { kind: "task", title, ...(body ? { body } : {}) });
  return r.ok ? { ok: "Task opened.", ref: itemRef(r.value.item as TaskItem) } : fail(r);
}

/** A person opens a decision. A decision item has no context field, so context is the first comment on it. */
export async function openDecision(
  w: RoomWrite,
  input: { title: string; options: string[]; context?: string },
  now?: () => string,
): Promise<Outcome> {
  const title = input.title.trim();
  const options = input.options.map((o) => o.trim()).filter(Boolean);
  const context = (input.context ?? "").trim();
  if (!title) return { error: "Write the question to decide.", field: "title" };
  // Core accepts any number of options; the page asks for a real choice.
  if (options.length < 2) return { error: "Give at least two options.", field: "option" };
  if (context) {
    const v = validateDraft({ kind: "message", body: context }); // check before anything is written
    if (!v.ok) return { ...fail(v), field: "context" };
  }
  const r = await commands.postItem(ctxOf(w, now), w.room.id, w.author, {
    kind: "decision",
    title,
    options: options.map((o) => ({ title: o, summary: o })),
  });
  if (!r.ok) return fail(r);
  const d = r.value.item as DecisionItem;
  if (context) {
    const m = await commands.postItem(ctxOf(w, now), w.room.id, w.author, { kind: "message", body: context, parentId: d.id });
    if (!m.ok) return fail(m);
  }
  return { ok: "Decision opened.", ref: itemRef(d) };
}

/** A person records the outcome of an open decision. The reason is a comment on it, as with reopening. */
export async function recordOutcome(
  w: RoomWrite,
  itemId: string,
  optionId: string,
  reason: string,
  now?: () => string,
): Promise<Outcome> {
  const d = await decisionIn(w, itemId);
  if (typeof d === "string") return { error: d };
  if (!optionId) return { error: "Pick one of the options.", field: "option" };
  if (!reason.trim()) return { error: "Give a short reason.", field: "reason" };
  const note = { kind: "message", body: reason.trim(), parentId: d.id } as const;
  const v = validateDraft(note); // check before the decision changes
  if (!v.ok) return { ...fail(v), field: "reason" };
  const r = await commands.decide(ctxOf(w, now), d.id, w.author, optionId);
  if (!r.ok) return fail(r);
  const m = await commands.postItem(ctxOf(w, now), w.room.id, w.author, note);
  return m.ok ? { ok: "Outcome recorded." } : fail(m);
}
