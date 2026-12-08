/**
 * Task lifecycle (R2-T3): pure transitions.
 *
 *   open --claim--> claimed --done--> done
 *   claimed --release--> open        done --reopen--> open
 *   open --done--> done  (creator only)
 *
 * Each function returns the next task state (version + 1) or a readable error.
 * Atomicity comes from the store: the next state is committed only if the
 * stored version still equals the version this was computed from.
 */
import { err, invalid, ok, type Result } from "./result";
import { itemRef, type Author, type TaskItem } from "./schemas";

export const DEFAULT_STALE_CLAIM_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export interface TransitionContext {
  /** Who acts. */
  actor: Author;
  /** ISO timestamp of the action. */
  at: string;
}

function bump(task: TaskItem, at: string, patch: Partial<TaskItem>): TaskItem {
  const next: TaskItem = { ...task, ...patch, updatedAt: at, version: task.version + 1 };
  // Drop keys set to undefined so stored JSON stays clean.
  for (const k of Object.keys(next) as Array<keyof TaskItem>) if (next[k] === undefined) delete next[k];
  return next;
}

function who(a: Author): string {
  return a.agentId ? `person ${a.personId} (agent ${a.agentId})` : `person ${a.personId}`;
}

/** True when the task is claimed and the claim is older than `maxAgeMs`. */
export function isStaleClaim(
  task: TaskItem,
  now: string | number | Date,
  maxAgeMs: number = DEFAULT_STALE_CLAIM_MS,
): boolean {
  if (task.status !== "claimed" || !task.claim) return false;
  const nowMs = typeof now === "number" ? now : new Date(now).getTime();
  return nowMs - Date.parse(task.claim.at) > maxAgeMs;
}

export function claimTask(task: TaskItem, ctx: TransitionContext): Result<TaskItem> {
  const ref = itemRef(task);
  if (task.status === "claimed") {
    return err(
      "conflict",
      `${ref} is already claimed by ${task.claim ? who(task.claim.by) : "someone"} since ${task.claim?.at}. Message them, or wait until the claim is released.`,
    );
  }
  if (task.status === "done") return invalid(`${ref} is already done. Reopen it first if more work is needed.`);
  return ok(bump(task, ctx.at, { status: "claimed", claim: { by: ctx.actor, at: ctx.at } }));
}

export function releaseTask(
  task: TaskItem,
  ctx: TransitionContext & { staleAfterMs?: number },
): Result<TaskItem> {
  const ref = itemRef(task);
  if (task.status !== "claimed" || !task.claim) return invalid(`${ref} is ${task.status}, so there is no claim to release.`);
  const holder = task.claim.by.personId === ctx.actor.personId;
  if (!holder && !isStaleClaim(task, ctx.at, ctx.staleAfterMs)) {
    return err(
      "forbidden",
      `${ref} is claimed by ${who(task.claim.by)}. Only they can release it, unless the claim is stale (older than ${Math.round((ctx.staleAfterMs ?? DEFAULT_STALE_CLAIM_MS) / 3_600_000)} hours).`,
    );
  }
  return ok(bump(task, ctx.at, { status: "open", claim: undefined }));
}

export function completeTask(task: TaskItem, ctx: TransitionContext): Result<TaskItem> {
  const ref = itemRef(task);
  if (task.status === "done") return invalid(`${ref} is already done.`);
  if (task.status === "claimed") {
    if (task.claim && task.claim.by.personId !== ctx.actor.personId) {
      return err("forbidden", `${ref} is claimed by ${who(task.claim.by)}. Only they can mark it done.`);
    }
  } else if (task.author.personId !== ctx.actor.personId) {
    return err("forbidden", `${ref} is open. Claim it first, or ask its creator to close it.`);
  }
  return ok(bump(task, ctx.at, { status: "done", doneAt: ctx.at }));
}

export function reopenTask(task: TaskItem, ctx: TransitionContext): Result<TaskItem> {
  if (task.status !== "done") return invalid(`${itemRef(task)} is ${task.status}; only a done task can be reopened.`);
  return ok(bump(task, ctx.at, { status: "open", claim: undefined, doneAt: undefined }));
}
