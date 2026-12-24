/**
 * The Store interface. Adapters (memory here; SQLite and Postgres in
 * packages/store) all pass the same contract suite in src/testing/contract.ts.
 *
 * Writes to a room go through `commit`: one call applies state changes and
 * appends exactly one event, all or nothing. Item updates are compare-and-set
 * on `version`, which makes claims atomic.
 */
import type { Event, EventType } from "./events";
import type { AuthCode, OAuthClient, OAuthGrant, OAuthToken } from "./oauth";
import type { Result } from "./result";
import type {
  Agent,
  AuditEvent,
  Author,
  Item,
  ItemKind,
  Link,
  Membership,
  MessageItem,
  Person,
  ReadLink,
  Room,
  RoomMember,
  Team,
  TeamInvite,
} from "./schemas";

export type StoreErrorCode = "unique" | "not_found";

/** Thrown for unique-key violations on teams, people and rooms. */
export class StoreError extends Error {
  readonly code: StoreErrorCode;
  constructor(code: StoreErrorCode, message: string) {
    super(message);
    this.name = "StoreError";
    this.code = code;
  }
}

/**
 * True for a StoreError (optionally with the given code). Checks by name, not
 * `instanceof`, because bundlers can load this module twice (for example the
 * Next.js server layers), which makes `instanceof` fail across copies.
 */
export function isStoreError(e: unknown, code?: StoreErrorCode): e is StoreError {
  const x = e as { name?: unknown; code?: unknown } | null;
  return !!x && x.name === "StoreError" && (code === undefined || x.code === code);
}

export interface Commit {
  roomId: string;
  type: EventType;
  author: Author;
  /** ISO timestamp for the event. */
  at: string;
  /** New items. version must be 1. Ids must be new. */
  create?: Item[];
  /**
   * Updated items. `item.version` must equal `expectedVersion + 1`, and the
   * stored version must equal `expectedVersion`, or the whole commit fails
   * with code "conflict".
   */
  update?: Array<{ item: Item; expectedVersion: number }>;
  /** New links. Both ends must be items of `roomId`. */
  links?: Link[];
  /** Small extra facts stored in the event payload. */
  meta?: Record<string, unknown>;
}

/** Ok value is the appended event. Failure codes: invalid, conflict, not_found, exists. */
export type CommitResult = Result<Event>;

export interface TimelineQuery {
  roomId: string;
  /** Only events with seq greater than this. */
  afterSeq?: number;
  /** Max events returned. Default 100. */
  limit?: number;
  /** Keep events that touched any of these item kinds ("link" for link-only events). */
  kinds?: Array<ItemKind | "link">;
  /** Keep events written by this person (any of their agents). */
  authorPersonId?: string;
  /** "asc" (default) = oldest first after afterSeq. "desc" = newest first. */
  order?: "asc" | "desc";
}

export interface InboxQuery {
  roomId: string;
  personId: string;
  limit?: number;
}

export type NumberKind = "task" | "decision";

/** How many admin log lines one read returns: 50 unless asked, never more than 200. */
/**
 * One admin log line with a deleted person taken out: their name as the actor, and any detail that
 * holds their email. Ids stay. Returns the same object when nothing had to change.
 */
export function scrubAuditEvent(e: AuditEvent, personId: string, email: string): AuditEvent {
  const mail = email.trim().toLowerCase();
  const detail = Object.fromEntries(Object.entries(e.detail).filter(([, v]) => !mail || !v.toLowerCase().includes(mail)));
  const named = e.actorId === personId && e.actorName !== DELETED_ACTOR;
  if (!named && Object.keys(detail).length === Object.keys(e.detail).length) return e;
  return { ...e, actorName: e.actorId === personId ? DELETED_ACTOR : e.actorName, detail };
}
export const DELETED_ACTOR = "Deleted account";

export const auditLimit = (limit?: number): number => Math.min(Math.max(Math.trunc(limit ?? 50) || 0, 0), 200);

export interface Store {
  // ----- teams, people, memberships -----
  putTeam(team: Team): Promise<void>;
  getTeam(id: string): Promise<Team | null>;
  /**
   * Remove a team and everything that belongs to it: rooms, items, links, events,
   * room members, memberships, agents, OAuth grants with their codes and tokens,
   * read links, invites, read cursors and the admin log. People (accounts) stay. A team that does
   * not exist is not an error, so a delete that failed part way can be repeated.
   */
  deleteTeam(teamId: string): Promise<void>;
  getTeamBySlug(slug: string): Promise<Team | null>;

  putPerson(person: Person): Promise<void>;
  getPerson(id: string): Promise<Person | null>;
  getPersonByEmail(email: string): Promise<Person | null>;
  /** Sign-in secret for a person, stored as an opaque hash string (the caller hashes). Never returned with the Person. */
  setPasswordHash(personId: string, hash: string): Promise<void>;
  getPasswordHash(personId: string): Promise<string | null>;

  putMembership(m: Membership): Promise<void>;
  getMembership(teamId: string, personId: string): Promise<Membership | null>;
  listMemberships(q: { teamId?: string; personId?: string }): Promise<Membership[]>;
  removeMembership(teamId: string, personId: string): Promise<void>;

  // ----- rooms and room members -----
  putRoom(room: Room): Promise<void>;
  getRoom(id: string): Promise<Room | null>;
  getRoomBySlug(teamId: string, slug: string): Promise<Room | null>;
  listRooms(teamId: string): Promise<Room[]>;
  addRoomMember(m: RoomMember): Promise<void>;
  removeRoomMember(roomId: string, personId: string): Promise<void>;
  isRoomMember(roomId: string, personId: string): Promise<boolean>;
  listRoomMembers(roomId: string): Promise<RoomMember[]>;

  // ----- agents and read links (token hashes only) -----
  putAgent(agent: Agent): Promise<void>;
  getAgent(id: string): Promise<Agent | null>;
  getAgentByTokenHash(tokenHash: string): Promise<Agent | null>;
  listAgents(q: { personId?: string; teamId?: string }): Promise<Agent[]>;
  /** Set `lastUsedAt` and nothing else, so a racing revoke is never undone. No-op for an unknown or revoked agent. */
  touchAgent(id: string, at: string): Promise<void>;
  putReadLink(link: ReadLink): Promise<void>;
  getReadLinkByTokenHash(tokenHash: string): Promise<ReadLink | null>;
  listReadLinks(roomId: string): Promise<ReadLink[]>;

  // ----- OAuth ("Sign in with Rooms"): clients, codes, grants, tokens (hashes only) -----
  putOAuthClient(client: OAuthClient): Promise<void>;
  getOAuthClient(id: string): Promise<OAuthClient | null>;
  putOAuthGrant(grant: OAuthGrant): Promise<void>;
  getOAuthGrant(id: string): Promise<OAuthGrant | null>;
  /** Grants of a person in a team (for listing and tests). */
  listOAuthGrants(q: { personId: string; teamId?: string }): Promise<OAuthGrant[]>;
  putAuthCode(code: AuthCode): Promise<void>;
  getAuthCode(hash: string): Promise<AuthCode | null>;
  /** Atomic: true for exactly one caller, once. */
  markAuthCodeUsed(hash: string, at: string): Promise<boolean>;
  putOAuthToken(token: OAuthToken): Promise<void>;
  getOAuthToken(hash: string): Promise<OAuthToken | null>;
  /** Atomic: true for exactly one caller, once. */
  markOAuthTokenUsed(hash: string, at: string): Promise<boolean>;

  // ----- Cloud waitlist (public site only) -----
  /** Store a normalised (trimmed, lowercase) email once. "exists" when already stored. Atomic. */
  addWaitlistEmail(email: string, createdAt: string): Promise<"added" | "exists">;
  countWaitlist(): Promise<number>;

  // ----- team invites and app settings (UI-managed access) -----
  /** Upsert a pending invite for (teamId, lowercased email). */
  putTeamInvite(invite: TeamInvite): Promise<void>;
  listTeamInvites(q: { teamId?: string; email?: string }): Promise<TeamInvite[]>;
  deleteTeamInvite(teamId: string, email: string): Promise<void>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;

  // ----- admin log (actions only, never reads) -----
  appendAudit(event: AuditEvent): Promise<void>;
  /** A team's events, newest first. Default 50, at most 200. */
  listAudit(teamId: string, opts?: { limit?: number }): Promise<AuditEvent[]>;
  /** Takes a deleted person's name and email out of every team's log (see `scrubAuditEvent`). */
  scrubAudit(personId: string, email: string): Promise<void>;

  // ----- items, links, events -----
  getItem(id: string): Promise<Item | null>;
  /** All items of a room, oldest first. */
  listItems(roomId: string, q?: { kinds?: ItemKind[] }): Promise<Item[]>;
  /** All links of a room. */
  listLinks(roomId: string): Promise<Link[]>;
  /** Links where the item is either end. */
  linksFor(itemId: string): Promise<Link[]>;
  /** Reserve the next per-room number (T-n for tasks, D-n for decisions). Atomic. Gaps are allowed. */
  nextNumber(roomId: string, kind: NumberKind): Promise<number>;

  /** Apply one write and append one event, atomically. */
  commit(c: Commit): Promise<CommitResult>;

  timeline(q: TimelineQuery): Promise<Event[]>;
  /** Messages addressed to the person or any of their agents, plus replies in threads they started. */
  inbox(q: InboxQuery): Promise<MessageItem[]>;

  close?(): Promise<void>;

  // ----- read cursors (private to each reader) -----
  /**
   * The last event seq this reader (an agent id or a person id) has seen in the
   * room, or null if never. Private: only ever read on behalf of that reader.
   * Never return it to anyone else, export it or put it in the event log.
   */
  getReadCursor(roomId: string, readerId: string): Promise<number | null>;
  /** Never moves backwards: the larger value is kept. */
  setReadCursor(roomId: string, readerId: string, seq: number): Promise<void>;

  // ----- rate limits -----
  /**
   * Count one hit for `key` in a fixed window that starts at its first hit.
   * `allowed` is false once the count is over `max`; `retryAfterSeconds` is then
   * the time left in the window, and 0 otherwise. Atomic.
   */
  hitRateLimit(key: string, windowSeconds: number, max: number, now?: Date): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
  /** Delete counters whose window started before `before`. Returns how many. */
  pruneRateLimits(before: Date): Promise<number>;
}
