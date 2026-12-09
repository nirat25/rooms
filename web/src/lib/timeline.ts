import type { Event, EventType, Item } from "@rooms/core";

const VERBS: Record<EventType, string> = {
  "message.created": "posted a message",
  "task.created": "created a task",
  "evidence.created": "added evidence",
  "decision.created": "opened a decision",
  "check.created": "added a check",
  "task.claimed": "claimed a task",
  "task.released": "released a task",
  "task.completed": "completed a task",
  "task.reopened": "reopened a task",
  "decision.decided": "decided",
  "decision.reopened": "reopened a decision",
  "decision.option_cut": "cut an option",
  "decision.agreement_set": "set a stance on a decision",
  "decision.agreement_cleared": "cleared a stance on a decision",
  "decision.reopen_kept": "kept a decision",
  "decision.reopen_keep_undone": "took back a keep on a decision",
  "check.resulted": "posted a check result",
  "link.created": "linked items",
};

export function describeEvent(e: Event): { verb: string; subject: string | null } {
  const item: Item | undefined = e.payload.items[0];
  let subject: string | null = null;
  if (item) {
    const raw = "title" in item ? item.title : "body" in item ? item.body : item.condition;
    subject = raw.length > 160 ? `${raw.slice(0, 157)}…` : raw;
  }
  return { verb: VERBS[e.type] ?? e.type, subject };
}
