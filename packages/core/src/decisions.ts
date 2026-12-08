/**
 * Pure transitions for decisions and checks. Same shape as tasks.ts:
 * return the next item (version + 1) or a readable error.
 *
 *   open | reopened --decide--> decided --reopen--> reopened --decide--> decided
 */
import { err, invalid, ok, type Result } from "./result";
import { itemRef, type Author, type CheckItem, type DecisionItem } from "./schemas";
import type { TransitionContext } from "./tasks";

type Stance = DecisionItem["agreement"][number]["stance"];

function bump<T extends DecisionItem | CheckItem>(item: T, at: string, patch: Partial<T>): T {
  const next = { ...item, ...patch, updatedAt: at, version: item.version + 1 } as T;
  for (const k of Object.keys(next) as Array<keyof T>) if (next[k] === undefined) delete next[k];
  return next;
}

export function decide(decision: DecisionItem, optionId: string, ctx: TransitionContext): Result<DecisionItem> {
  const ref = itemRef(decision);
  if (decision.status === "decided") return invalid(`${ref} is already decided. Reopen it first to decide again.`);
  const option = decision.options.find((o) => o.id === optionId);
  if (!option) {
    return invalid(`${ref} has no option "${optionId}". Options: ${decision.options.map((o) => o.id).join(", ") || "(none)"}.`);
  }
  if (option.cut) return invalid(`Option "${optionId}" of ${ref} was cut (${option.cut.reason}) and cannot be chosen.`);
  return ok(bump(decision, ctx.at, { status: "decided", chosenOptionId: optionId, decidedAt: ctx.at }));
}

export function reopenDecision(decision: DecisionItem, ctx: TransitionContext): Result<DecisionItem> {
  if (decision.status !== "decided") return invalid(`${itemRef(decision)} is ${decision.status}; only a decided decision can be reopened.`);
  return ok(bump(decision, ctx.at, { status: "reopened", reopenedAt: ctx.at, chosenOptionId: undefined }));
}

export function cutOption(
  decision: DecisionItem,
  optionId: string,
  reason: string,
  ctx: TransitionContext,
): Result<DecisionItem> {
  const ref = itemRef(decision);
  if (!reason.trim()) return invalid("A cut needs a reason.");
  const option = decision.options.find((o) => o.id === optionId);
  if (!option) return invalid(`${ref} has no option "${optionId}".`);
  if (option.cut) return invalid(`Option "${optionId}" of ${ref} is already cut.`);
  if (decision.chosenOptionId === optionId) return invalid(`Option "${optionId}" is the chosen option of ${ref}; reopen the decision first.`);
  const options = decision.options.map((o) => (o.id === optionId ? { ...o, cut: { reason } } : o));
  return ok(bump(decision, ctx.at, { options }));
}

/** Set (or replace) one person's stance. A person has one stance per decision. */
export function setAgreement(
  decision: DecisionItem,
  personId: string,
  stance: Stance,
  note: string | undefined,
  ctx: TransitionContext,
): Result<DecisionItem> {
  const entry = note && note.trim() ? { personId, stance, note } : { personId, stance };
  const others = decision.agreement.filter((a) => a.personId !== personId);
  return ok(bump(decision, ctx.at, { agreement: [...others, entry] }));
}

/** Post the result of a check. A result is posted once. */
export function recordCheckResult(
  check: CheckItem,
  result: { value: string; met: boolean },
  ctx: TransitionContext,
): Result<CheckItem> {
  if (check.result) return err("conflict", `${itemRef(check)} already has a result (${check.result.value}).`);
  if (!result.value.trim()) return invalid("A check result needs a value, for example the measured number.");
  const postedBy: Author = ctx.actor;
  return ok(bump(check, ctx.at, { result: { value: result.value, met: result.met, postedBy, at: ctx.at } }));
}
