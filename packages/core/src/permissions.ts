/**
 * Permissions (R2-T7). Rules:
 *
 * - A person reads or writes a room only if they are in the room's team AND are
 *   a member of that room.
 * - An agent acts as its person, in its own team only. It is dead once revoked.
 *   Its writes are signed {personId, agentId}.
 * - A read link reads exactly one room, never writes, and is dead once revoked.
 * - Archived rooms are read-only.
 * - Nothing crosses rooms or teams, including through links.
 *
 * `evaluateRoomAccess` is pure. The `authorize*` helpers load the facts from a Store.
 */
import type { Result } from "./result";
import { err, ok } from "./result";
import type { Agent, Author, Item, Membership, ReadLink, Room } from "./schemas";
import type { Store } from "./store";
import { sha256Hex } from "./tokens";

export type Principal =
  | { type: "person"; personId: string }
  | { type: "agent"; agent: Agent }
  | { type: "readlink"; link: ReadLink };

export type Action = "read" | "write";

/** Facts about the person the principal acts as. */
export interface AccessFacts {
  room: Room;
  membership: Membership | null;
  isRoomMember: boolean;
}

export interface AccessGrant {
  room: Room;
  /** What to sign writes with. Null for read links (they cannot write). */
  author: Author | null;
  /** The person the access derives from. Null for read links. */
  personId: string | null;
}

export function actingPersonId(p: Principal): string | null {
  return p.type === "person" ? p.personId : p.type === "agent" ? p.agent.personId : null;
}

export function evaluateRoomAccess(p: Principal, action: Action, facts: AccessFacts): Result<AccessGrant> {
  const { room } = facts;
  if (action === "write" && room.archivedAt) {
    return err("forbidden", `Room "${room.name}" is archived and read-only.`);
  }
  if (p.type === "readlink") {
    if (p.link.revokedAt) return err("forbidden", "This read link has been revoked.");
    if (p.link.roomId !== room.id) return err("forbidden", "This read link is for a different room.");
    if (action === "write") return err("forbidden", "Read links are read-only.");
    return ok({ room, author: null, personId: null });
  }
  if (p.type === "agent") {
    if (p.agent.revokedAt) return err("forbidden", `Agent "${p.agent.label}" has been revoked.`);
    if (p.agent.teamId !== room.teamId) return err("forbidden", `Agent "${p.agent.label}" belongs to a different team than this room.`);
  }
  const personId = actingPersonId(p)!;
  if (!facts.membership || facts.membership.personId !== personId || facts.membership.teamId !== room.teamId) {
    return err("forbidden", "You are not a member of this room's team.");
  }
  if (!facts.isRoomMember) return err("forbidden", `You are not a member of room "${room.name}".`);
  return ok({
    room,
    personId,
    author: { personId, agentId: p.type === "agent" ? p.agent.id : null },
  });
}

/** Load the facts for `roomId` and decide. A missing room reads as forbidden, so ids do not leak. */
export async function authorizeRoom(
  store: Store,
  p: Principal,
  roomId: string,
  action: Action,
): Promise<Result<AccessGrant>> {
  const room = await store.getRoom(roomId);
  if (!room) return err("forbidden", "No such room, or you cannot access it.");
  const personId = actingPersonId(p);
  const membership = personId ? await store.getMembership(room.teamId, personId) : null;
  const isRoomMember = personId ? await store.isRoomMember(room.id, personId) : false;
  return evaluateRoomAccess(p, action, { room, membership, isRoomMember });
}

/** Read an item the principal may see. Missing and forbidden look the same. */
export async function authorizeItem(
  store: Store,
  p: Principal,
  itemId: string,
  action: Action,
): Promise<Result<{ item: Item; grant: AccessGrant }>> {
  const item = await store.getItem(itemId);
  if (!item) return err("forbidden", "No such item, or you cannot access it.");
  const grant = await authorizeRoom(store, p, item.roomId, action);
  return grant.ok ? ok({ item, grant: grant.value }) : grant;
}

/**
 * Items linked to `itemId` that the principal may read. Links never cross
 * rooms, and this re-checks: a link or item from another room is dropped.
 */
export async function readLinkedItems(store: Store, p: Principal, itemId: string): Promise<Result<Item[]>> {
  const base = await authorizeItem(store, p, itemId, "read");
  if (!base.ok) return base;
  const roomId = base.value.item.roomId;
  const out: Item[] = [];
  for (const link of await store.linksFor(itemId)) {
    if (link.roomId !== roomId) continue;
    const otherId = link.fromId === itemId ? link.toId : link.fromId;
    const other = await store.getItem(otherId);
    if (other && other.roomId === roomId) out.push(other);
  }
  return ok(out);
}

// ----- team management -----

export const canManageTeam = (m: Membership | null, teamId: string): boolean =>
  !!m && m.teamId === teamId && m.role === "owner";

/** Agent tokens are scoped to one person and one team; a person mints their own, owners may mint for others. */
export function canMintAgentToken(
  actor: { personId: string; membership: Membership | null },
  subjectPersonId: string,
  teamId: string,
): boolean {
  if (!actor.membership || actor.membership.teamId !== teamId || actor.membership.personId !== actor.personId) return false;
  return actor.personId === subjectPersonId || actor.membership.role === "owner";
}

// ----- token authentication -----

/** Resolve a bearer agent token. Revoked or unknown tokens give the same message. */
export async function authenticateAgentToken(store: Store, token: string): Promise<Result<Agent>> {
  const agent = await store.getAgentByTokenHash(await sha256Hex(token));
  if (!agent || agent.revokedAt) return err("forbidden", "Invalid or revoked agent token.");
  return ok(agent);
}

export async function authenticateReadLinkToken(store: Store, token: string): Promise<Result<ReadLink>> {
  const link = await store.getReadLinkByTokenHash(await sha256Hex(token));
  if (!link || link.revokedAt) return err("forbidden", "Invalid or revoked read link.");
  return ok(link);
}
