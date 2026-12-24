/** In-memory Store for tests and local agent work. Single-threaded JS makes `commit` atomic. */
import { eventKinds, type Event } from "./events";
import type { AuthCode, OAuthClient, OAuthGrant, OAuthToken } from "./oauth";
import { inboxFor } from "./messages";
import { err, invalid, ok } from "./result";
import {
  validateItem,
  validateLink,
  type Agent,
  type Item,
  type ItemKind,
  type Link,
  type Membership,
  type MessageItem,
  type Person,
  type ReadLink,
  type Room,
  type RoomMember,
  type Team,
  type TeamInvite,
  type AuditEvent,
} from "./schemas";
import { newId } from "./ids";
import {
  StoreError,
  type Commit,
  type CommitResult,
  type InboxQuery,
  type NumberKind,
  type Store,
  type TimelineQuery,
  auditLimit,
  scrubAuditEvent,
} from "./store";

const clone = <T>(x: T): T => structuredClone(x);
const cmpCreated = (a: Item, b: Item) =>
  a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1;

export class MemoryStore implements Store {
  private teams = new Map<string, Team>();
  private people = new Map<string, Person>();
  private passwordHashes = new Map<string, string>();
  private memberships = new Map<string, Membership>();
  private rooms = new Map<string, Room>();
  private roomMembers = new Map<string, RoomMember>();
  private agents = new Map<string, Agent>();
  private readLinks = new Map<string, ReadLink>();
  private oauthClients = new Map<string, OAuthClient>();
  private oauthGrants = new Map<string, OAuthGrant>();
  private authCodes = new Map<string, AuthCode>();
  private oauthTokens = new Map<string, OAuthToken>();
  private items = new Map<string, Item>();
  private links = new Map<string, Link>();
  private events = new Map<string, Event[]>();
  private counters = new Map<string, number>();
  private readCursors = new Map<string, number>();

  // ----- teams, people, memberships -----
  async putTeam(team: Team) {
    for (const t of this.teams.values()) {
      if (t.slug === team.slug && t.id !== team.id) throw new StoreError("unique", `Team slug "${team.slug}" is taken.`);
    }
    this.teams.set(team.id, clone(team));
  }
  async getTeam(id: string) {
    return clone(this.teams.get(id) ?? null);
  }
  async deleteTeam(teamId: string) {
    const rooms = new Set([...this.rooms.values()].filter((r) => r.teamId === teamId).map((r) => r.id));
    const grants = new Set([...this.oauthGrants.values()].filter((g) => g.teamId === teamId).map((g) => g.id));
    const drop = <V>(map: Map<string, V>, hit: (value: V, key: string) => boolean) => {
      for (const [key, value] of map) if (hit(value, key)) map.delete(key);
    };
    drop(this.items, (i) => rooms.has(i.roomId));
    drop(this.links, (l) => rooms.has(l.roomId));
    drop(this.readLinks, (l) => rooms.has(l.roomId));
    drop(this.roomMembers, (m) => rooms.has(m.roomId));
    drop(this.events, (_, roomId) => rooms.has(roomId));
    drop(this.counters, (_, key) => rooms.has(key.slice(0, key.lastIndexOf(":"))));
    drop(this.readCursors, (_, key) => rooms.has((JSON.parse(key) as [string, string])[0]));
    drop(this.authCodes, (c) => c.teamId === teamId);
    drop(this.oauthTokens, (t) => grants.has(t.grantId));
    drop(this.oauthGrants, (g) => g.teamId === teamId);
    drop(this.agents, (a) => a.teamId === teamId);
    drop(this.teamInvites, (i) => i.teamId === teamId);
    drop(this.auditEvents, (e) => e.teamId === teamId);
    drop(this.memberships, (m) => m.teamId === teamId);
    drop(this.rooms, (r) => r.teamId === teamId);
    this.teams.delete(teamId);
  }
  async getTeamBySlug(slug: string) {
    for (const t of this.teams.values()) if (t.slug === slug) return clone(t);
    return null;
  }

  async putPerson(person: Person) {
    const email = person.email.toLowerCase();
    for (const p of this.people.values()) {
      if (p.email.toLowerCase() === email && p.id !== person.id) {
        throw new StoreError("unique", `Email "${person.email}" is already registered.`);
      }
    }
    this.people.set(person.id, clone(person));
  }
  async getPerson(id: string) {
    return clone(this.people.get(id) ?? null);
  }
  async getPersonByEmail(email: string) {
    const e = email.toLowerCase();
    for (const p of this.people.values()) if (p.email.toLowerCase() === e) return clone(p);
    return null;
  }
  async setPasswordHash(personId: string, hash: string) {
    if (!this.people.has(personId)) throw new StoreError("not_found", `Person ${personId} does not exist.`);
    this.passwordHashes.set(personId, hash);
  }
  async getPasswordHash(personId: string) {
    return this.passwordHashes.get(personId) ?? null;
  }

  async putMembership(m: Membership) {
    this.memberships.set(`${m.teamId}:${m.personId}`, clone(m));
  }
  async getMembership(teamId: string, personId: string) {
    return clone(this.memberships.get(`${teamId}:${personId}`) ?? null);
  }
  async listMemberships(q: { teamId?: string; personId?: string }) {
    return [...this.memberships.values()]
      .filter((m) => (!q.teamId || m.teamId === q.teamId) && (!q.personId || m.personId === q.personId))
      .map(clone);
  }
  async removeMembership(teamId: string, personId: string) {
    this.memberships.delete(`${teamId}:${personId}`);
  }

  // ----- rooms -----
  async putRoom(room: Room) {
    for (const r of this.rooms.values()) {
      if (r.teamId === room.teamId && r.slug === room.slug && r.id !== room.id) {
        throw new StoreError("unique", `Room slug "${room.slug}" is taken in this team.`);
      }
    }
    this.rooms.set(room.id, clone(room));
  }
  async getRoom(id: string) {
    return clone(this.rooms.get(id) ?? null);
  }
  async getRoomBySlug(teamId: string, slug: string) {
    for (const r of this.rooms.values()) if (r.teamId === teamId && r.slug === slug) return clone(r);
    return null;
  }
  async listRooms(teamId: string) {
    return [...this.rooms.values()].filter((r) => r.teamId === teamId).map(clone);
  }
  async addRoomMember(m: RoomMember) {
    this.roomMembers.set(`${m.roomId}:${m.personId}`, clone(m));
  }
  async removeRoomMember(roomId: string, personId: string) {
    this.roomMembers.delete(`${roomId}:${personId}`);
  }
  async isRoomMember(roomId: string, personId: string) {
    return this.roomMembers.has(`${roomId}:${personId}`);
  }
  async listRoomMembers(roomId: string) {
    return [...this.roomMembers.values()].filter((m) => m.roomId === roomId).map(clone);
  }

  // ----- agents and read links -----
  async putAgent(agent: Agent) {
    this.agents.set(agent.id, clone(agent));
  }
  async getAgent(id: string) {
    return clone(this.agents.get(id) ?? null);
  }
  async touchAgent(id: string, at: string) {
    const a = this.agents.get(id);
    if (a && !a.revokedAt) this.agents.set(id, { ...a, lastUsedAt: at });
  }
  async getAgentByTokenHash(tokenHash: string) {
    for (const a of this.agents.values()) if (a.tokenHash === tokenHash) return clone(a);
    return null;
  }
  async listAgents(q: { personId?: string; teamId?: string }) {
    return [...this.agents.values()]
      .filter((a) => (!q.personId || a.personId === q.personId) && (!q.teamId || a.teamId === q.teamId))
      .map(clone);
  }
  // ----- OAuth -----
  async putOAuthClient(c: OAuthClient) {
    this.oauthClients.set(c.id, clone(c));
  }
  async getOAuthClient(id: string) {
    return clone(this.oauthClients.get(id) ?? null);
  }
  async putOAuthGrant(g: OAuthGrant) {
    this.oauthGrants.set(g.id, clone(g));
  }
  async getOAuthGrant(id: string) {
    return clone(this.oauthGrants.get(id) ?? null);
  }
  async listOAuthGrants(q: { personId: string; teamId?: string }) {
    return [...this.oauthGrants.values()].filter((g) => g.personId === q.personId && (!q.teamId || g.teamId === q.teamId)).map(clone);
  }
  async putAuthCode(c: AuthCode) {
    this.authCodes.set(c.hash, clone(c));
  }
  async getAuthCode(hash: string) {
    return clone(this.authCodes.get(hash) ?? null);
  }
  async markAuthCodeUsed(hash: string, at: string) {
    const c = this.authCodes.get(hash);
    if (!c || c.usedAt) return false;
    c.usedAt = at;
    return true;
  }
  async putOAuthToken(t: OAuthToken) {
    this.oauthTokens.set(t.hash, clone(t));
  }
  async getOAuthToken(hash: string) {
    return clone(this.oauthTokens.get(hash) ?? null);
  }
  async markOAuthTokenUsed(hash: string, at: string) {
    const t = this.oauthTokens.get(hash);
    if (!t || t.usedAt) return false;
    t.usedAt = at;
    return true;
  }

  private waitlist = new Map<string, string>();
  async addWaitlistEmail(email: string, createdAt: string): Promise<"added" | "exists"> {
    if (this.waitlist.has(email)) return "exists";
    this.waitlist.set(email, createdAt);
    return "added";
  }
  async countWaitlist(): Promise<number> {
    return this.waitlist.size;
  }

  private teamInvites = new Map<string, TeamInvite>();
  private settings = new Map<string, string>();
  async putTeamInvite(invite: TeamInvite) {
    const email = invite.email.trim().toLowerCase();
    this.teamInvites.set(`${invite.teamId}|${email}`, clone({ ...invite, email }));
  }
  async listTeamInvites(q: { teamId?: string; email?: string }) {
    const email = q.email?.trim().toLowerCase();
    return [...this.teamInvites.values()]
      .filter((i) => (!q.teamId || i.teamId === q.teamId) && (!email || i.email === email))
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.email < b.email ? -1 : a.email > b.email ? 1 : 0))
      .map(clone);
  }
  async deleteTeamInvite(teamId: string, email: string) {
    this.teamInvites.delete(`${teamId}|${email.trim().toLowerCase()}`);
  }
  private auditEvents = new Map<string, AuditEvent>();
  async appendAudit(event: AuditEvent) {
    this.auditEvents.set(event.id, clone(event));
  }
  async scrubAudit(personId: string, email: string) {
    for (const [id, e] of this.auditEvents) this.auditEvents.set(id, clone(scrubAuditEvent(e, personId, email)));
  }
  async listAudit(teamId: string, opts: { limit?: number } = {}) {
    return [...this.auditEvents.values()]
      .filter((e) => e.teamId === teamId)
      .sort((a, b) => (a.at > b.at ? -1 : a.at < b.at ? 1 : a.id > b.id ? -1 : a.id < b.id ? 1 : 0))
      .slice(0, auditLimit(opts.limit))
      .map(clone);
  }
  async getSetting(key: string) {
    return this.settings.get(key) ?? null;
  }
  async setSetting(key: string, value: string) {
    this.settings.set(key, value);
  }

  async putReadLink(link: ReadLink) {
    this.readLinks.set(link.id, clone(link));
  }
  async getReadLinkByTokenHash(tokenHash: string) {
    for (const l of this.readLinks.values()) if (l.tokenHash === tokenHash) return clone(l);
    return null;
  }
  async listReadLinks(roomId: string) {
    return [...this.readLinks.values()].filter((l) => l.roomId === roomId).map(clone);
  }

  // ----- items, links -----
  async getItem(id: string) {
    return clone(this.items.get(id) ?? null);
  }
  async listItems(roomId: string, q?: { kinds?: ItemKind[] }) {
    return [...this.items.values()]
      .filter((i) => i.roomId === roomId && (!q?.kinds || q.kinds.includes(i.kind)))
      .sort(cmpCreated)
      .map(clone);
  }
  async listLinks(roomId: string) {
    return [...this.links.values()].filter((l) => l.roomId === roomId).map(clone);
  }
  async linksFor(itemId: string) {
    return [...this.links.values()].filter((l) => l.fromId === itemId || l.toId === itemId).map(clone);
  }
  async nextNumber(roomId: string, kind: NumberKind) {
    const key = `${roomId}:${kind}`;
    const n = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, n);
    return n;
  }

  // ----- commit -----
  async commit(c: Commit): Promise<CommitResult> {
    if (!this.rooms.has(c.roomId)) return err("not_found", `Room ${c.roomId} does not exist.`);

    const created = new Map<string, Item>();
    for (const raw of c.create ?? []) {
      const v = validateItem(raw);
      if (!v.ok) return v;
      const item = v.value;
      if (item.roomId !== c.roomId) return invalid(`Item ${item.id} belongs to room ${item.roomId}, not ${c.roomId}.`);
      if (item.version !== 1) return invalid(`New item ${item.id} must have version 1.`);
      if (this.items.has(item.id) || created.has(item.id)) return err("exists", `Item ${item.id} already exists.`);
      created.set(item.id, item);
    }

    const updated = new Map<string, Item>();
    for (const { item: raw, expectedVersion } of c.update ?? []) {
      const v = validateItem(raw);
      if (!v.ok) return v;
      const next = v.value;
      const current = this.items.get(next.id);
      if (!current) return err("not_found", `Item ${next.id} does not exist.`);
      if (current.roomId !== c.roomId || next.roomId !== c.roomId) return invalid(`Item ${next.id} is not in room ${c.roomId}.`);
      if (current.version !== expectedVersion) {
        return err(
          "conflict",
          `Item ${next.id} changed since you read it (stored version ${current.version}, you expected ${expectedVersion}). Read it again and retry.`,
        );
      }
      if (next.version !== expectedVersion + 1) return invalid(`Updated item ${next.id} must have version ${expectedVersion + 1}.`);
      if (next.kind !== current.kind) return invalid(`Item ${next.id} cannot change kind.`);
      if (next.createdAt !== current.createdAt || next.author.personId !== current.author.personId) {
        return invalid(`Item ${next.id}: createdAt and author cannot change.`);
      }
      if (updated.has(next.id) || created.has(next.id)) return invalid(`Item ${next.id} appears twice in one commit.`);
      updated.set(next.id, next);
    }

    const newLinks: Link[] = [];
    const linkKeys = new Set([...this.links.values()].map((l) => `${l.fromId}|${l.toId}|${l.kind}`));
    for (const raw of c.links ?? []) {
      const v = validateLink(raw);
      if (!v.ok) return v;
      const link = v.value;
      if (link.roomId !== c.roomId) return invalid(`Link ${link.id} belongs to room ${link.roomId}, not ${c.roomId}.`);
      for (const end of [link.fromId, link.toId]) {
        const it = created.get(end) ?? this.items.get(end);
        if (!it) return err("not_found", `Link ${link.id}: item ${end} does not exist.`);
        if (it.roomId !== c.roomId) return invalid(`Link ${link.id}: links cannot cross rooms (item ${end} is in another room).`);
      }
      const key = `${link.fromId}|${link.toId}|${link.kind}`;
      if (linkKeys.has(key) || this.links.has(link.id)) return err("exists", `Link ${link.fromId} ${link.kind} ${link.toId} already exists.`);
      linkKeys.add(key);
      newLinks.push(link);
    }

    // All checks passed: apply.
    for (const i of created.values()) this.items.set(i.id, clone(i));
    for (const i of updated.values()) this.items.set(i.id, clone(i));
    for (const l of newLinks) this.links.set(l.id, clone(l));

    const log = this.events.get(c.roomId) ?? [];
    const event: Event = {
      id: newId("evt"),
      roomId: c.roomId,
      seq: log.length + 1,
      at: c.at,
      author: clone(c.author),
      type: c.type,
      payload: {
        items: [...created.values(), ...updated.values()].map(clone),
        links: newLinks.map(clone),
        ...(c.meta ? { meta: clone(c.meta) } : {}),
      },
    };
    log.push(event);
    this.events.set(c.roomId, log);
    return ok(clone(event));
  }

  async timeline(q: TimelineQuery): Promise<Event[]> {
    const limit = q.limit ?? 100;
    let list = (this.events.get(q.roomId) ?? []).filter(
      (e) =>
        e.seq > (q.afterSeq ?? 0) &&
        (!q.authorPersonId || e.author.personId === q.authorPersonId) &&
        (!q.kinds || eventKinds(e).some((k) => q.kinds!.includes(k))),
    );
    if (q.order === "desc") list = [...list].reverse();
    return list.slice(0, limit).map(clone);
  }

  async inbox(q: InboxQuery): Promise<MessageItem[]> {
    const agentIds = (await this.listAgents({ personId: q.personId })).map((a) => a.id);
    const items = await this.listItems(q.roomId);
    const all = inboxFor(items, { personId: q.personId, agentIds });
    return q.limit ? all.slice(-q.limit) : all;
  }

  // ----- read cursors (private to each reader) -----
  async getReadCursor(roomId: string, readerId: string): Promise<number | null> {
    return this.readCursors.get(JSON.stringify([roomId, readerId])) ?? null;
  }
  async setReadCursor(roomId: string, readerId: string, seq: number): Promise<void> {
    const key = JSON.stringify([roomId, readerId]);
    this.readCursors.set(key, Math.max(seq, this.readCursors.get(key) ?? seq));
  }

  // ----- rate limits -----
  private rateCounters = new Map<string, { windowStart: number; count: number }>();
  async hitRateLimit(key: string, windowSeconds: number, max: number, now: Date = new Date()) {
    const at = now.getTime();
    const windowMs = windowSeconds * 1000;
    let c = this.rateCounters.get(key);
    if (!c || c.windowStart <= at - windowMs) this.rateCounters.set(key, (c = { windowStart: at, count: 0 }));
    c.count += 1;
    const allowed = c.count <= max;
    return { allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((c.windowStart + windowMs - at) / 1000)) };
  }
  async pruneRateLimits(before: Date): Promise<number> {
    let n = 0;
    for (const [key, c] of this.rateCounters) {
      if (c.windowStart < before.getTime()) {
        this.rateCounters.delete(key);
        n++;
      }
    }
    return n;
  }
}
