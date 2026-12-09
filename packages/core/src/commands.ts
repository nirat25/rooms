/**
 * Write operations over a Store: validate, apply a pure transition, commit with
 * compare-and-set, return the new item and the event. Every function appends
 * exactly one event on success and none on failure.
 *
 * These functions do not check permissions. Callers authorize first (see
 * permissions.ts) and pass the resulting `author`.
 */
import * as decisions from "./decisions";
import type { Event, EventType } from "./events";
import { newId } from "./ids";
import { err, invalid, ok, type Result } from "./result";
import {
  itemRef,
  validateDraft,
  type Author,
  type CheckItem,
  type DecisionItem,
  type Item,
  type ItemDraft,
  type Link,
  type LinkKind,
  type TaskItem,
} from "./schemas";
import type { Store } from "./store";
import * as tasks from "./tasks";

export interface CommandContext {
  store: Store;
  /** ISO timestamp source. Default: the system clock. */
  now?: () => string;
  /** ID source. Default: sortable random ids. */
  newId?: (prefix?: string) => string;
}

export interface Written<T extends Item = Item> {
  item: T;
  event: Event;
}

const nowOf = (ctx: CommandContext) => (ctx.now ?? (() => new Date().toISOString()))();
const idOf = (ctx: CommandContext, prefix?: string) => (ctx.newId ?? newId)(prefix);

/** Post a new item from a draft ({kind: "task", title: ...}). */
export async function postItem(
  ctx: CommandContext,
  roomId: string,
  author: Author,
  draftInput: unknown,
  opts: { links?: ReadonlyArray<{ kind: LinkKind; toId: string }> } = {},
): Promise<Result<Written & { links: Link[] }>> {
  const dv = validateDraft(draftInput);
  if (!dv.ok) return dv;
  const draft = dv.value;
  const room = await ctx.store.getRoom(roomId);
  if (!room) return err("not_found", `Room ${roomId} does not exist.`);

  const refErr = await checkReferences(ctx.store, room.teamId, roomId, draft);
  if (refErr) return refErr;

  const at = nowOf(ctx);
  const base = {
    id: idOf(ctx, draft.kind.slice(0, 3)),
    roomId,
    author,
    createdAt: at,
    updatedAt: at,
    version: 1,
    ...(draft.source ? { source: draft.source } : {}),
  };

  let item: Item;
  switch (draft.kind) {
    case "message":
      item = {
        ...base,
        kind: "message",
        body: draft.body,
        ...(draft.to ? { to: draft.to } : {}),
        ...(draft.parentId ? { parentId: draft.parentId } : {}),
      };
      break;
    case "task":
      item = {
        ...base,
        kind: "task",
        number: await ctx.store.nextNumber(roomId, "task"),
        title: draft.title,
        ...(draft.body ? { body: draft.body } : {}),
        status: "open",
      };
      break;
    case "evidence":
      item = {
        ...base,
        kind: "evidence",
        subtype: draft.subtype,
        body: draft.body,
        ...(draft.quote ? { quote: draft.quote } : {}),
      };
      break;
    case "decision":
      item = {
        ...base,
        kind: "decision",
        number: await ctx.store.nextNumber(roomId, "decision"),
        title: draft.title,
        status: "open",
        options: draft.options.map((o, i) => ({ id: o.id ?? `o${i + 1}`, title: o.title, summary: o.summary })),
        agreement: [],
      };
      break;
    case "check":
      item = {
        ...base,
        kind: "check",
        decisionId: draft.decisionId,
        condition: draft.condition,
        ownerPersonId: draft.ownerPersonId,
        dueOn: draft.dueOn,
      };
      break;
  }

  // Links from the new item go in the same commit, so the post and its links land together or not at all.
  const links: Link[] = (opts.links ?? []).map((l) => ({
    id: idOf(ctx, "lnk"),
    roomId,
    fromId: item.id,
    toId: l.toId,
    kind: l.kind,
    author,
    createdAt: at,
  }));
  const r = await ctx.store.commit({
    roomId,
    type: `${draft.kind}.created`,
    author,
    at,
    create: [item],
    ...(links.length ? { links } : {}),
  });
  return r.ok ? ok({ item, event: r.value, links }) : r;
}

async function checkReferences(
  store: Store,
  teamId: string,
  roomId: string,
  draft: ItemDraft,
): Promise<Result<never> | null> {
  const errors: string[] = [];
  if (draft.kind === "message") {
    if (draft.parentId) {
      const parent = await store.getItem(draft.parentId);
      if (!parent || parent.roomId !== roomId) errors.push(`parentId: no item ${draft.parentId} in this room.`);
    }
    if (draft.to?.personId && !(await store.getMembership(teamId, draft.to.personId))) {
      errors.push(`to.personId: ${draft.to.personId} is not in this team.`);
    }
    if (draft.to?.agentId) {
      const agent = await store.getAgent(draft.to.agentId);
      if (!agent || agent.teamId !== teamId) errors.push(`to.agentId: no agent ${draft.to.agentId} in this team.`);
    }
  }
  if (draft.kind === "check") {
    const d = await store.getItem(draft.decisionId);
    if (!d || d.roomId !== roomId || d.kind !== "decision") errors.push(`decisionId: no decision ${draft.decisionId} in this room.`);
    if (!(await store.getMembership(teamId, draft.ownerPersonId))) errors.push(`ownerPersonId: ${draft.ownerPersonId} is not in this team.`);
  }
  return errors.length ? invalid(...errors) : null;
}

/** Read an item, apply `fn`, commit with compare-and-set on the version we read. */
async function mutate<K extends Item["kind"], T extends Extract<Item, { kind: K }>>(
  ctx: CommandContext,
  itemId: string,
  kind: K,
  author: Author,
  type: EventType,
  fn: (item: T, at: string) => Result<T>,
  meta?: Record<string, unknown>,
): Promise<Result<Written<T>>> {
  const current = await ctx.store.getItem(itemId);
  if (!current) return err("not_found", `No item ${itemId}.`);
  if (current.kind !== kind) return invalid(`${itemRef(current)} is a ${current.kind}, not a ${kind}.`);
  const at = nowOf(ctx);
  const next = fn(current as unknown as T, at);
  if (!next.ok) return next;
  const r = await ctx.store.commit({
    roomId: current.roomId,
    type,
    author,
    at,
    update: [{ item: next.value, expectedVersion: current.version }],
    ...(meta ? { meta } : {}),
  });
  return r.ok ? ok({ item: next.value, event: r.value }) : r;
}

// ----- tasks -----

export const claimTask = (ctx: CommandContext, itemId: string, actor: Author) =>
  mutate<"task", TaskItem>(ctx, itemId, "task", actor, "task.claimed", (t, at) => tasks.claimTask(t, { actor, at }));

export const releaseTask = (ctx: CommandContext, itemId: string, actor: Author, opts?: { staleAfterMs?: number }) =>
  mutate<"task", TaskItem>(ctx, itemId, "task", actor, "task.released", (t, at) =>
    tasks.releaseTask(t, { actor, at, ...(opts?.staleAfterMs !== undefined ? { staleAfterMs: opts.staleAfterMs } : {}) }),
  );

export const completeTask = (ctx: CommandContext, itemId: string, actor: Author) =>
  mutate<"task", TaskItem>(ctx, itemId, "task", actor, "task.completed", (t, at) => tasks.completeTask(t, { actor, at }));

export const reopenTask = (ctx: CommandContext, itemId: string, actor: Author) =>
  mutate<"task", TaskItem>(ctx, itemId, "task", actor, "task.reopened", (t, at) => tasks.reopenTask(t, { actor, at }));

// ----- decisions and checks -----

export const decide = (ctx: CommandContext, itemId: string, actor: Author, optionId: string) =>
  mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.decided", (d, at) => decisions.decide(d, optionId, { actor, at }), { optionId });

export const reopenDecision = (ctx: CommandContext, itemId: string, actor: Author) =>
  mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.reopened", (d, at) => decisions.reopenDecision(d, { actor, at }));

export const cutOption = (ctx: CommandContext, itemId: string, actor: Author, optionId: string, reason: string) =>
  mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.option_cut", (d, at) => decisions.cutOption(d, optionId, reason, { actor, at }), { optionId });

export const setAgreement = (
  ctx: CommandContext,
  itemId: string,
  actor: Author,
  stance: "agrees" | "concern" | "disagrees",
  note?: string,
) =>
  mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.agreement_set", (d, at) =>
    decisions.setAgreement(d, actor.personId, stance, note, { actor, at }),
  );

export const clearAgreement = (ctx: CommandContext, itemId: string, actor: Author) =>
  mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.agreement_cleared", (d, at) =>
    decisions.clearAgreement(d, actor.personId, { actor, at }),
  );

/** Answer a reopen request with "keep the decision". To agree to reopen, call `reopenDecision`. */
export async function keepDecision(ctx: CommandContext, itemId: string, actor: Author) {
  const current = await ctx.store.getItem(itemId);
  if (!current) return err("not_found", `No item ${itemId}.`);
  if (current.kind !== "decision") return invalid(`${itemRef(current)} is a ${current.kind}, not a decision.`);
  const links = await ctx.store.listLinks(current.roomId);
  const members = (await ctx.store.listRoomMembers(current.roomId)).map((m) => m.personId);
  return mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.reopen_kept", (d, at) =>
    decisions.keepDecision(d, links, members, { actor, at }),
  );
}

/** Take back your own "keep the decision" while the reopen request still stands. */
export async function unkeepDecision(ctx: CommandContext, itemId: string, actor: Author) {
  const current = await ctx.store.getItem(itemId);
  if (!current) return err("not_found", `No item ${itemId}.`);
  if (current.kind !== "decision") return invalid(`${itemRef(current)} is a ${current.kind}, not a decision.`);
  const links = await ctx.store.listLinks(current.roomId);
  const members = (await ctx.store.listRoomMembers(current.roomId)).map((m) => m.personId);
  return mutate<"decision", DecisionItem>(ctx, itemId, "decision", actor, "decision.reopen_keep_undone", (d, at) =>
    decisions.unkeepDecision(d, links, members, { actor, at }),
  );
}

export const postCheckResult = (
  ctx: CommandContext,
  itemId: string,
  actor: Author,
  result: { value: string; met: boolean },
) =>
  mutate<"check", CheckItem>(ctx, itemId, "check", actor, "check.resulted", (c, at) => decisions.recordCheckResult(c, result, { actor, at }));

// ----- links -----

export async function linkItems(
  ctx: CommandContext,
  roomId: string,
  author: Author,
  fromId: string,
  toId: string,
  kind: LinkKind,
): Promise<Result<{ link: Link; event: Event }>> {
  const at = nowOf(ctx);
  const link: Link = { id: idOf(ctx, "lnk"), roomId, fromId, toId, kind, author, createdAt: at };
  const r = await ctx.store.commit({ roomId, type: "link.created", author, at, links: [link] });
  return r.ok ? ok({ link, event: r.value }) : r;
}
