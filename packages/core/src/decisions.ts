/**
 * Pure transitions for decisions and checks. Same shape as tasks.ts:
 * return the next item (version + 1) or a readable error.
 *
 *   open | reopened --decide--> decided --reopen--> reopened --decide--> decided
 */
import { err, invalid, ok, type Result } from "./result";
import { itemRef, type Author, type CheckItem, type DecisionItem, type Link, type ReopenKept } from "./schemas";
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
  return ok(bump(decision, ctx.at, { status: "decided", chosenOptionId: optionId, decidedAt: ctx.at, reopenKept: undefined }));
}

export function reopenDecision(decision: DecisionItem, ctx: TransitionContext): Result<DecisionItem> {
  if (decision.status !== "decided") return invalid(`${itemRef(decision)} is ${decision.status}; only a decided decision can be reopened.`);
  return ok(bump(decision, ctx.at, { status: "reopened", reopenedAt: ctx.at, chosenOptionId: undefined, reopenKept: undefined }));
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

/**
 * Set (or replace) one person's stance. A person has one stance per decision.
 * When an AI acts for the person (`ctx.actor.agentId`), the entry keeps the AI's id as the signature.
 */
export function setAgreement(
  decision: DecisionItem,
  personId: string,
  stance: Stance,
  note: string | undefined,
  ctx: TransitionContext,
): Result<DecisionItem> {
  const agentId = ctx.actor.personId === personId ? ctx.actor.agentId : null;
  const entry = {
    personId,
    stance,
    ...(note && note.trim() ? { note } : {}),
    ...(agentId ? { agentId } : {}),
  };
  const others = decision.agreement.filter((a) => a.personId !== personId);
  return ok(bump(decision, ctx.at, { agreement: [...others, entry] }));
}

/** Remove one person's stance ("Not yet"). Refused when they have none. */
export function clearAgreement(decision: DecisionItem, personId: string, ctx: TransitionContext): Result<DecisionItem> {
  if (!decision.agreement.some((a) => a.personId === personId)) {
    return invalid(`Person ${personId} has no stance on ${itemRef(decision)} to clear.`);
  }
  return ok(bump(decision, ctx.at, { agreement: decision.agreement.filter((a) => a.personId !== personId) }));
}

// ----- reopen requests -----
//
// A challenge is evidence linked `contradicts` to a decided decision, made after it was decided.
// "Agree to reopen" is the existing reopen. "Keep the decision" is recorded on the decision itself
// (`reopenKept`, signed with the person and any AI), because the event log already snapshots items:
// no new item kind or link kind is needed, and the answer replays from the log. The record is
// cleared when the decision is reopened or decided again, and a keep older than the newest
// challenge does not count, so a fresh challenge asks everyone again.

export interface ReopenRequest {
  /** Time of the newest challenge. */
  since: string;
  /** Challenging evidence ids, oldest first. */
  evidenceIds: string[];
  /** People who raised a challenge. They count as answered. */
  challengers: string[];
  /** Answers of "keep" that count (made after the newest challenge). */
  kept: ReopenKept[];
  /** Room members who have not answered. */
  waitingOn: string[];
  /** True while someone has not answered. False once every member answered (the decision stands). */
  open: boolean;
}

/** The reopen request on a decision, or null when it is not decided or has no challenge after it was decided. */
export function reopenRequest(
  decision: DecisionItem,
  links: readonly Link[],
  memberIds: readonly string[],
): ReopenRequest | null {
  if (decision.status !== "decided" || !decision.decidedAt) return null;
  const challenges = links
    .filter((l) => l.kind === "contradicts" && l.toId === decision.id && l.createdAt > decision.decidedAt!)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
  if (challenges.length === 0) return null;
  const since = challenges[challenges.length - 1]!.createdAt;
  const challengers = [...new Set(challenges.map((l) => l.author.personId))];
  const kept = (decision.reopenKept ?? []).filter((k) => k.at >= since);
  const answered = new Set([...challengers, ...kept.map((k) => k.personId)]);
  const waitingOn = memberIds.filter((id) => !answered.has(id));
  return {
    since,
    evidenceIds: [...new Set(challenges.map((l) => l.fromId))],
    challengers,
    kept,
    waitingOn,
    open: waitingOn.length > 0,
  };
}

/** One member answers a reopen request with "keep the decision". */
export function keepDecision(
  decision: DecisionItem,
  links: readonly Link[],
  memberIds: readonly string[],
  ctx: TransitionContext,
): Result<DecisionItem> {
  const ref = itemRef(decision);
  const req = reopenRequest(decision, links, memberIds);
  if (!req) return invalid(`${ref} has no reopen request to answer.`);
  const who = ctx.actor.personId;
  if (!memberIds.includes(who)) return invalid(`Only room members can answer a reopen request on ${ref}.`);
  if (req.challengers.includes(who)) return invalid(`You raised the challenge on ${ref}, so you cannot keep it.`);
  if (req.kept.some((k) => k.personId === who)) return invalid(`You already chose to keep ${ref}.`);
  const entry: ReopenKept = { personId: who, ...(ctx.actor.agentId ? { agentId: ctx.actor.agentId } : {}), at: ctx.at };
  const others = (decision.reopenKept ?? []).filter((k) => k.personId !== who);
  return ok(bump(decision, ctx.at, { reopenKept: [...others, entry] }));
}

/**
 * Take back your own "keep the decision" while the request still stands. The inverse of `keepDecision`:
 * it removes only your answer, so you owe an answer again. Refused when there is no request (the decision
 * was reopened or decided again, which clears every keep) or when you have no keep to take back.
 */
export function unkeepDecision(
  decision: DecisionItem,
  links: readonly Link[],
  memberIds: readonly string[],
  ctx: TransitionContext,
): Result<DecisionItem> {
  const ref = itemRef(decision);
  const req = reopenRequest(decision, links, memberIds);
  if (!req) return invalid(`${ref} has no reopen request, so there is no keep to take back.`);
  const who = ctx.actor.personId;
  if (!req.kept.some((k) => k.personId === who)) return invalid(`You have not chosen to keep ${ref}.`);
  const rest = (decision.reopenKept ?? []).filter((k) => k.personId !== who);
  return ok(bump(decision, ctx.at, { reopenKept: rest.length ? rest : undefined }));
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
