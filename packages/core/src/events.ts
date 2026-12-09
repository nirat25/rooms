/**
 * Append-only room event log (R2-T5). Every write appends exactly one event.
 * The payload carries full snapshots of the items and links the write touched,
 * so `replay` can rebuild current state from the log alone.
 */
import type { Author, Item, Link } from "./schemas";

export type EventType =
  | "message.created"
  | "task.created"
  | "evidence.created"
  | "decision.created"
  | "check.created"
  | "task.claimed"
  | "task.released"
  | "task.completed"
  | "task.reopened"
  | "decision.decided"
  | "decision.reopened"
  | "decision.option_cut"
  | "decision.agreement_set"
  | "decision.agreement_cleared"
  | "decision.reopen_kept"
  | "decision.reopen_keep_undone"
  | "check.resulted"
  | "link.created";

export interface EventPayload {
  /** Snapshots of the items written, after the write. */
  items: Item[];
  /** Links created by the write. */
  links: Link[];
  /** Small extra facts, e.g. { optionId } for a decision. */
  meta?: Record<string, unknown>;
}

export interface Event {
  id: string;
  roomId: string;
  /** Monotonic per room, starting at 1, no gaps. */
  seq: number;
  at: string;
  author: Author;
  type: EventType;
  payload: EventPayload;
}

export interface RoomState {
  items: Map<string, Item>;
  links: Map<string, Link>;
}

/**
 * Rebuild current room state from events. Events must be one room's complete
 * log from seq 1, in any order. Throws RangeError if the log has a gap,
 * duplicate or mixed rooms: that is corruption, not a user error.
 */
export function replay(events: readonly Event[]): RoomState {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  const state: RoomState = { items: new Map(), links: new Map() };
  let expected = 1;
  const roomId = sorted[0]?.roomId;
  for (const e of sorted) {
    if (e.roomId !== roomId) throw new RangeError(`replay: mixed rooms (${roomId} and ${e.roomId})`);
    if (e.seq !== expected) throw new RangeError(`replay: expected seq ${expected} but found ${e.seq} in room ${e.roomId}`);
    expected += 1;
    for (const item of e.payload.items) state.items.set(item.id, structuredClone(item));
    for (const link of e.payload.links) state.links.set(link.id, structuredClone(link));
  }
  return state;
}

/** Which item kinds an event touched ("link" when it only added links). */
export function eventKinds(e: Event): Array<Item["kind"] | "link"> {
  const kinds = new Set<Item["kind"] | "link">(e.payload.items.map((i) => i.kind));
  if (e.payload.links.length > 0) kinds.add("link");
  return [...kinds];
}
