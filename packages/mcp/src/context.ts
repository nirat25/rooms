/** Shared plumbing for tools: errors, room and item lookup, per-call context. */
import { authorizeRoom, errorText, isHiddenFrom, itemRef } from "@rooms/core";
import type { Agent, Author, CommandContext, Item, Principal, Result, Room, Store } from "@rooms/core";
import type { AskFn } from "./types";

export type ToolErrorCode = "invalid" | "not_found" | "forbidden" | "conflict" | "not_configured";

/** Thrown inside a tool; the server turns it into an `isError` result with a stable code. */
export class ToolError extends Error {
  readonly code: ToolErrorCode;
  constructor(code: ToolErrorCode, message: string) {
    super(message);
    this.name = "ToolError";
    this.code = code;
  }
}

/** Unwrap a core Result. Core's "exists" maps to "conflict". */
export function unwrap<T>(r: Result<T>): T {
  if (r.ok) return r.value;
  throw new ToolError(r.code === "exists" ? "conflict" : r.code, errorText(r));
}

export interface ToolContext {
  store: Store;
  agent: Agent;
  principal: Principal;
  now: () => string;
  baseUrl?: string;
  ask?: AskFn;
  /** Command context for @rooms/core writes. */
  cmd: CommandContext;
}

export interface RoomAccess {
  room: Room;
  author: Author;
  personId: string;
}

/** Find a room by slug in the token's team and check access with core. Re-run on every tool call. */
export async function useRoom(ctx: ToolContext, slug: string, action: "read" | "write"): Promise<RoomAccess> {
  const room = await ctx.store.getRoomBySlug(ctx.agent.teamId, slug.trim().toLowerCase());
  // A people-only room is absent for an agent: same error, same text as a slug that does not exist.
  if (!room || isHiddenFrom(room, ctx.principal)) {
    throw new ToolError("not_found", `No room "${slug}" in your team. Call room_list to see the rooms you can use.`);
  }
  const grant = unwrap(await authorizeRoom(ctx.store, ctx.principal, room.id, action));
  if (!grant.author || !grant.personId) throw new ToolError("forbidden", "This credential cannot write.");
  return { room: grant.room, author: grant.author, personId: grant.personId };
}

const REF = /^(T|D)-(\d+)$/i;
const KIND_REF = /^(message|task|evidence|decision|check):(.+)$/;

/** Find an item of `items` (one room) by human ref (T-3, D-1, evidence:ID) or id. */
export function resolveItem(items: readonly Item[], raw: string, field: string, kind?: Item["kind"]): Item {
  const text = raw.trim();
  let found: Item | undefined;
  const m = REF.exec(text);
  if (m) {
    const wantKind = m[1]!.toUpperCase() === "T" ? "task" : "decision";
    const n = Number(m[2]);
    found = items.find((i) => i.kind === wantKind && "number" in i && i.number === n);
  } else {
    const k = KIND_REF.exec(text);
    if (k) found = items.find((i) => i.kind === k[1] && i.id === k[2]);
    else found = items.find((i) => i.id === text);
  }
  if (!found) {
    throw new ToolError("not_found", `${field}: no item "${text}" in this room. Use a reference like T-3 or D-1, or one shown by room_brief or room_show.`);
  }
  if (kind && found.kind !== kind) {
    throw new ToolError("invalid", `${field}: ${itemRef(found)} is a ${found.kind}, but a ${kind} is needed.`);
  }
  return found;
}
