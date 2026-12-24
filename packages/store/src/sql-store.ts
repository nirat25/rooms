/**
 * One Store implementation over a tiny driver interface. The SQLite and
 * Postgres entry points each supply a driver; the SQL is shared. It uses
 * plain SQL that both dialects accept (`?` placeholders, ON CONFLICT upserts,
 * RETURNING), so it also runs on Cloudflare D1.
 *
 * Concurrency: `commit` runs in one transaction that first takes the room's
 * event counter row (an upsert that locks the row until the transaction ends).
 * That serialises commits per room, so `seq` has no gaps and compare-and-set
 * updates see current rows. The driver adds its own guard (see sqlite.ts).
 */
import {
  StoreError,
  auditLimit,
  scrubAuditEvent,
  err,
  eventKinds,
  inboxFor,
  invalid,
  newId,
  ok,
  validateItem,
  validateLink,
} from "@rooms/core";
import type {
  Agent,
  AuditEvent,
  AuthCode,
  Commit,
  CommitResult,
  Event,
  InboxQuery,
  Item,
  ItemKind,
  Link,
  Membership,
  MessageItem,
  NumberKind,
  OAuthClient,
  OAuthGrant,
  OAuthToken,
  Person,
  ReadLink,
  Room,
  RoomMember,
  Store,
  Team,
  TeamInvite,
  TimelineQuery,
} from "@rooms/core";
import { migrations, type Dialect } from "./migrations";

export type Row = Record<string, unknown>;

/** Run SQL with `?` placeholders. `{table}` tokens are expanded by the store. */
export interface Conn {
  all(sql: string, params?: unknown[]): Promise<Row[]>;
  /** Returns the number of rows changed. */
  run(sql: string, params?: unknown[]): Promise<number>;
}

export interface Driver extends Conn {
  readonly dialect: Dialect;
  /** SQL text put before every table name: `"rooms".` on Postgres, empty on SQLite. */
  readonly prefix: string;
  /** Run `fn` in a transaction: commit if it returns, roll back if it throws. */
  tx<T>(fn: (c: Conn) => Promise<T>): Promise<T>;
  close?(): Promise<void>;
}

export interface SqlStoreOptions {
  /** Run pending migrations before the first operation. Default true. */
  autoMigrate?: boolean;
}

/** Thrown inside a transaction to roll it back and return a typed result. */
class Abort extends Error {
  constructor(readonly result: CommitResult & { ok: false }) {
    super("commit aborted");
  }
}

export function isUniqueViolation(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const x = e as { code?: unknown; message?: unknown; errcode?: unknown };
  return (
    x.code === "23505" || // Postgres unique_violation
    x.errcode === 2067 || // SQLITE_CONSTRAINT_UNIQUE
    x.errcode === 1555 || // SQLITE_CONSTRAINT_PRIMARYKEY
    (typeof x.message === "string" && x.message.includes("UNIQUE constraint failed"))
  );
}

const json = (x: unknown) => JSON.stringify(x);
const parse = <T>(row: Row | undefined): T | null => (row ? (JSON.parse(row.data as string) as T) : null);
const parseAll = <T>(rows: Row[]): T[] => rows.map((r) => JSON.parse(r.data as string) as T);
const marks = (n: number) => Array.from({ length: n }, () => "?").join(", ");

export class SqlStore implements Store {
  private migrated: Promise<void> | null = null;

  constructor(
    private readonly driver: Driver,
    private readonly opts: SqlStoreOptions = {},
  ) {}

  // ----- plumbing -----

  private sql(text: string): string {
    return text.replace(/\{(\w+)\}/g, (_m, name: string) => `${this.driver.prefix}${name}`);
  }

  private async ready(): Promise<void> {
    if (this.opts.autoMigrate === false) return;
    this.migrated ??= this.migrate().catch((e) => {
      this.migrated = null; // let the next call retry
      throw e;
    });
    await this.migrated;
  }

  private async all(text: string, params: unknown[] = []): Promise<Row[]> {
    await this.ready();
    return this.driver.all(this.sql(text), params);
  }
  private async one(text: string, params: unknown[] = []): Promise<Row | undefined> {
    return (await this.all(text, params))[0];
  }
  private async run(text: string, params: unknown[] = []): Promise<number> {
    await this.ready();
    return this.driver.run(this.sql(text), params);
  }
  private async tx<T>(fn: (c: Conn) => Promise<T>): Promise<T> {
    await this.ready();
    return this.driver.tx((raw) =>
      fn({
        all: (t, p) => raw.all(this.sql(t), p),
        run: (t, p) => raw.run(this.sql(t), p),
      }),
    );
  }

  /** Apply pending migrations. Safe to call any number of times, from any process. */
  async migrate(): Promise<void> {
    const list = migrations(this.driver.dialect);
    await this.driver.tx(async (raw) => {
      const q = {
        all: (t: string, p?: unknown[]) => raw.all(this.sql(t), p),
        run: (t: string, p?: unknown[]) => raw.run(this.sql(t), p),
      };
      if (this.driver.dialect === "postgres") {
        // Serialise concurrent migrators, and create the schema before its tables.
        await raw.all("SELECT pg_advisory_xact_lock(hashtext(?))", [this.driver.prefix]);
        await raw.run(`CREATE SCHEMA IF NOT EXISTS ${this.driver.prefix.slice(0, -1)}`);
      }
      await q.run(
        `CREATE TABLE IF NOT EXISTS {schema_migrations} (
           version INTEGER PRIMARY KEY,
           name TEXT NOT NULL,
           applied_at TEXT NOT NULL
         )`,
      );
      const done = new Set((await q.all("SELECT version FROM {schema_migrations}")).map((r) => Number(r.version)));
      for (const m of list) {
        if (done.has(m.version)) continue;
        for (const s of m.statements) await q.run(s);
        await q.run("INSERT INTO {schema_migrations} (version, name, applied_at) VALUES (?, ?, ?)", [
          m.version,
          m.name,
          new Date().toISOString(),
        ]);
      }
    });
  }

  async close(): Promise<void> {
    await this.driver.close?.();
  }

  private async putUnique(text: string, params: unknown[], message: string): Promise<void> {
    try {
      await this.run(text, params);
    } catch (e) {
      if (isUniqueViolation(e)) throw new StoreError("unique", message);
      throw e;
    }
  }

  // ----- teams, people, memberships -----

  async putTeam(team: Team) {
    await this.putUnique(
      `INSERT INTO {teams} (id, slug, data) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET slug = excluded.slug, data = excluded.data`,
      [team.id, team.slug, json(team)],
      `Team slug "${team.slug}" is taken.`,
    );
  }
  async getTeam(id: string) {
    return parse<Team>(await this.one("SELECT data FROM {teams} WHERE id = ?", [id]));
  }
  /** One transaction. Children go first: each step finds its rows through a parent that is still there. */
  async deleteTeam(teamId: string) {
    await this.tx(async (q) => {
      // Room-scoped tables have no team column.
      for (const table of ["read_cursors", "room_members", "read_links", "links", "items", "event_kinds", "events", "room_counters"]) {
        await q.run(`DELETE FROM {${table}} WHERE room_id IN (SELECT id FROM {rooms} WHERE team_id = ?)`, [teamId]);
      }
      // Codes and tokens keep their team (through the grant) only in the JSON.
      const grants = new Set((await q.all("SELECT id FROM {oauth_grants} WHERE team_id = ?", [teamId])).map((r) => r.id as string));
      for (const row of await q.all("SELECT hash, data FROM {oauth_codes}", [])) {
        if ((JSON.parse(row.data as string) as AuthCode).teamId === teamId) await q.run("DELETE FROM {oauth_codes} WHERE hash = ?", [row.hash]);
      }
      for (const row of await q.all("SELECT hash, data FROM {oauth_tokens}", [])) {
        if (grants.has((JSON.parse(row.data as string) as OAuthToken).grantId)) await q.run("DELETE FROM {oauth_tokens} WHERE hash = ?", [row.hash]);
      }
      for (const table of ["oauth_grants", "agents", "audit_events", "team_invites", "memberships", "rooms"]) {
        await q.run(`DELETE FROM {${table}} WHERE team_id = ?`, [teamId]);
      }
      await q.run("DELETE FROM {teams} WHERE id = ?", [teamId]);
    });
  }
  async getTeamBySlug(slug: string) {
    return parse<Team>(await this.one("SELECT data FROM {teams} WHERE slug = ?", [slug]));
  }

  async putPerson(person: Person) {
    await this.putUnique(
      `INSERT INTO {people} (id, email, data) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET email = excluded.email, data = excluded.data`,
      [person.id, person.email, json(person)],
      `Email "${person.email}" is already registered.`,
    );
  }
  async getPerson(id: string) {
    return parse<Person>(await this.one("SELECT data FROM {people} WHERE id = ?", [id]));
  }
  async getPersonByEmail(email: string) {
    return parse<Person>(await this.one("SELECT data FROM {people} WHERE lower(email) = ?", [email.toLowerCase()]));
  }
  async setPasswordHash(personId: string, hash: string) {
    await this.tx(async (c) => {
      const p = await c.all("SELECT id FROM {people} WHERE id = ?", [personId]);
      if (p.length === 0) throw new StoreError("not_found", `Person ${personId} does not exist.`);
      await c.run(
        `INSERT INTO {password_hashes} (person_id, hash) VALUES (?, ?)
         ON CONFLICT (person_id) DO UPDATE SET hash = excluded.hash`,
        [personId, hash],
      );
    });
  }
  async getPasswordHash(personId: string) {
    const r = await this.one("SELECT hash FROM {password_hashes} WHERE person_id = ?", [personId]);
    return r ? (r.hash as string) : null;
  }

  async putMembership(m: Membership) {
    await this.run(
      `INSERT INTO {memberships} (team_id, person_id, role) VALUES (?, ?, ?)
       ON CONFLICT (team_id, person_id) DO UPDATE SET role = excluded.role`,
      [m.teamId, m.personId, m.role],
    );
  }
  async getMembership(teamId: string, personId: string) {
    const r = await this.one("SELECT team_id, person_id, role FROM {memberships} WHERE team_id = ? AND person_id = ?", [teamId, personId]);
    return r ? toMembership(r) : null;
  }
  async removeMembership(teamId: string, personId: string) {
    await this.run("DELETE FROM {memberships} WHERE team_id = ? AND person_id = ?", [teamId, personId]);
  }
  async listMemberships(q: { teamId?: string; personId?: string }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.teamId) (where.push("team_id = ?"), params.push(q.teamId));
    if (q.personId) (where.push("person_id = ?"), params.push(q.personId));
    const rows = await this.all(
      `SELECT team_id, person_id, role FROM {memberships} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY team_id, person_id`,
      params,
    );
    return rows.map(toMembership);
  }

  // ----- rooms and room members -----

  async putRoom(room: Room) {
    await this.putUnique(
      `INSERT INTO {rooms} (id, team_id, slug, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET team_id = excluded.team_id, slug = excluded.slug, data = excluded.data`,
      [room.id, room.teamId, room.slug, json(room)],
      `Room slug "${room.slug}" is taken in this team.`,
    );
  }
  async getRoom(id: string) {
    return parse<Room>(await this.one("SELECT data FROM {rooms} WHERE id = ?", [id]));
  }
  async getRoomBySlug(teamId: string, slug: string) {
    return parse<Room>(await this.one("SELECT data FROM {rooms} WHERE team_id = ? AND slug = ?", [teamId, slug]));
  }
  async listRooms(teamId: string) {
    return parseAll<Room>(await this.all("SELECT data FROM {rooms} WHERE team_id = ? ORDER BY id", [teamId]));
  }
  async addRoomMember(m: RoomMember) {
    await this.run("INSERT INTO {room_members} (room_id, person_id) VALUES (?, ?) ON CONFLICT DO NOTHING", [m.roomId, m.personId]);
  }
  async removeRoomMember(roomId: string, personId: string) {
    await this.run("DELETE FROM {room_members} WHERE room_id = ? AND person_id = ?", [roomId, personId]);
  }
  async isRoomMember(roomId: string, personId: string) {
    return (await this.one("SELECT 1 AS x FROM {room_members} WHERE room_id = ? AND person_id = ?", [roomId, personId])) !== undefined;
  }
  async listRoomMembers(roomId: string) {
    const rows = await this.all("SELECT room_id, person_id FROM {room_members} WHERE room_id = ? ORDER BY person_id", [roomId]);
    return rows.map((r): RoomMember => ({ roomId: r.room_id as string, personId: r.person_id as string }));
  }

  // ----- agents and read links -----

  async putAgent(agent: Agent) {
    await this.putUnique(
      `INSERT INTO {agents} (id, person_id, team_id, token_hash, data) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET person_id = excluded.person_id, team_id = excluded.team_id,
         token_hash = excluded.token_hash, data = excluded.data`,
      [agent.id, agent.personId, agent.teamId, agent.tokenHash, json(agent)],
      "That agent token is already in use.",
    );
  }
  async getAgent(id: string) {
    return parse<Agent>(await this.one("SELECT data FROM {agents} WHERE id = ?", [id]));
  }
  async getAgentByTokenHash(tokenHash: string) {
    return parse<Agent>(await this.one("SELECT data FROM {agents} WHERE token_hash = ?", [tokenHash]));
  }
  async listAgents(q: { personId?: string; teamId?: string }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.personId) (where.push("person_id = ?"), params.push(q.personId));
    if (q.teamId) (where.push("team_id = ?"), params.push(q.teamId));
    return parseAll<Agent>(
      await this.all(`SELECT data FROM {agents} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id`, params),
    );
  }
  async touchAgent(id: string, at: string) {
    // Compare-and-set on the stored JSON, so a racing revoke or edit is never overwritten.
    for (let i = 0; i < 3; i++) {
      const row = await this.one("SELECT data FROM {agents} WHERE id = ?", [id]);
      if (!row) return;
      const agent = JSON.parse(row.data as string) as Agent;
      if (agent.revokedAt) return;
      const n = await this.run("UPDATE {agents} SET data = ? WHERE id = ? AND data = ?", [json({ ...agent, lastUsedAt: at }), id, row.data]);
      if (n > 0) return;
    }
  }

  // ----- OAuth -----

  async putOAuthClient(c: OAuthClient) {
    await this.run(
      `INSERT INTO {oauth_clients} (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data`,
      [c.id, json(c)],
    );
  }
  async getOAuthClient(id: string) {
    return parse<OAuthClient>(await this.one("SELECT data FROM {oauth_clients} WHERE id = ?", [id]));
  }
  async putOAuthGrant(g: OAuthGrant) {
    await this.run(
      `INSERT INTO {oauth_grants} (id, person_id, team_id, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET person_id = excluded.person_id, team_id = excluded.team_id, data = excluded.data`,
      [g.id, g.personId, g.teamId, json(g)],
    );
  }
  async getOAuthGrant(id: string) {
    return parse<OAuthGrant>(await this.one("SELECT data FROM {oauth_grants} WHERE id = ?", [id]));
  }
  async listOAuthGrants(q: { personId: string; teamId?: string }) {
    return parseAll<OAuthGrant>(
      await this.all(
        `SELECT data FROM {oauth_grants} WHERE person_id = ?${q.teamId ? " AND team_id = ?" : ""} ORDER BY id`,
        q.teamId ? [q.personId, q.teamId] : [q.personId],
      ),
    );
  }
  async putAuthCode(c: AuthCode) {
    const { usedAt, ...data } = c;
    await this.run(
      `INSERT INTO {oauth_codes} (hash, expires_at, used_at, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (hash) DO UPDATE SET expires_at = excluded.expires_at, data = excluded.data`,
      [c.hash, c.expiresAt, usedAt ?? null, json(data)],
    );
    // Drop codes that expired over a day before this one (clock-free housekeeping).
    await this.run("DELETE FROM {oauth_codes} WHERE expires_at < ?", [new Date(Date.parse(c.expiresAt) - 86_400_000).toISOString()]);
  }
  async getAuthCode(hash: string) {
    const row = await this.one("SELECT data, used_at FROM {oauth_codes} WHERE hash = ?", [hash]);
    if (!row) return null;
    const c = JSON.parse(row.data as string) as AuthCode;
    return row.used_at ? { ...c, usedAt: row.used_at as string } : c;
  }
  async markAuthCodeUsed(hash: string, at: string) {
    return (await this.run("UPDATE {oauth_codes} SET used_at = ? WHERE hash = ? AND used_at IS NULL", [at, hash])) > 0;
  }
  async putOAuthToken(t: OAuthToken) {
    const { usedAt, ...data } = t;
    await this.run(
      `INSERT INTO {oauth_tokens} (hash, expires_at, used_at, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (hash) DO UPDATE SET expires_at = excluded.expires_at, data = excluded.data`,
      [t.hash, t.expiresAt, usedAt ?? null, json(data)],
    );
    await this.run("DELETE FROM {oauth_tokens} WHERE expires_at < ?", [new Date(Date.parse(t.expiresAt) - 31 * 86_400_000).toISOString()]);
  }
  async getOAuthToken(hash: string) {
    const row = await this.one("SELECT data, used_at FROM {oauth_tokens} WHERE hash = ?", [hash]);
    if (!row) return null;
    const t = JSON.parse(row.data as string) as OAuthToken;
    return row.used_at ? { ...t, usedAt: row.used_at as string } : t;
  }
  async markOAuthTokenUsed(hash: string, at: string) {
    return (await this.run("UPDATE {oauth_tokens} SET used_at = ? WHERE hash = ? AND used_at IS NULL", [at, hash])) > 0;
  }

  async addWaitlistEmail(email: string, createdAt: string): Promise<"added" | "exists"> {
    const n = await this.run("INSERT INTO {waitlist} (email, created_at) VALUES (?, ?) ON CONFLICT (email) DO NOTHING", [email, createdAt]);
    return n > 0 ? "added" : "exists";
  }
  async countWaitlist(): Promise<number> {
    const row = await this.one("SELECT COUNT(*) AS n FROM {waitlist}", []);
    return Number(row?.n ?? 0);
  }

  async appendAudit(event: AuditEvent) {
    await this.run("INSERT INTO {audit_events} (id, team_id, at, data) VALUES (?, ?, ?, ?)", [event.id, event.teamId, event.at, json(event)]);
  }
  async scrubAudit(personId: string, email: string) {
    // LIKE only narrows the rows; `scrubAuditEvent` decides.
    const like = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;
    const rows = await this.all("SELECT data FROM {audit_events} WHERE data LIKE ? ESCAPE '\\' OR LOWER(data) LIKE ? ESCAPE '\\'", [
      like(personId),
      like(email.trim().toLowerCase()),
    ]);
    for (const before of parseAll<AuditEvent>(rows)) {
      const after = scrubAuditEvent(before, personId, email);
      if (after !== before) await this.run("UPDATE {audit_events} SET data = ? WHERE id = ?", [json(after), before.id]);
    }
  }
  async listAudit(teamId: string, opts: { limit?: number } = {}) {
    const rows = await this.all("SELECT data FROM {audit_events} WHERE team_id = ? ORDER BY at DESC, id DESC LIMIT ?", [teamId, auditLimit(opts.limit)]);
    return parseAll<AuditEvent>(rows);
  }

  async putTeamInvite(invite: TeamInvite) {
    const email = invite.email.trim().toLowerCase();
    const normalized = { ...invite, email };
    await this.run(
      `INSERT INTO {team_invites} (team_id, email, data) VALUES (?, ?, ?)
       ON CONFLICT (team_id, email) DO UPDATE SET data = excluded.data`,
      [normalized.teamId, email, json(normalized)],
    );
  }
  async listTeamInvites(q: { teamId?: string; email?: string }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.teamId) {
      where.push("team_id = ?");
      params.push(q.teamId);
    }
    if (q.email) {
      where.push("email = ?");
      params.push(q.email.trim().toLowerCase());
    }
    const sql = where.length ? `SELECT data FROM {team_invites} WHERE ${where.join(" AND ")}` : "SELECT data FROM {team_invites}";
    return parseAll<TeamInvite>(await this.all(sql, params)).sort((a, b) =>
      a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.email < b.email ? -1 : a.email > b.email ? 1 : 0,
    );
  }
  async deleteTeamInvite(teamId: string, email: string) {
    await this.run("DELETE FROM {team_invites} WHERE team_id = ? AND email = ?", [teamId, email.trim().toLowerCase()]);
  }
  async getSetting(key: string) {
    const row = await this.one("SELECT value FROM {app_settings} WHERE key = ?", [key]);
    return typeof row?.value === "string" ? row.value : null;
  }
  async setSetting(key: string, value: string) {
    await this.run(
      `INSERT INTO {app_settings} (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [key, value],
    );
  }

  async putReadLink(link: ReadLink) {
    await this.putUnique(
      `INSERT INTO {read_links} (id, room_id, token_hash, data) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET room_id = excluded.room_id, token_hash = excluded.token_hash, data = excluded.data`,
      [link.id, link.roomId, link.tokenHash, json(link)],
      "That read link token is already in use.",
    );
  }
  async getReadLinkByTokenHash(tokenHash: string) {
    return parse<ReadLink>(await this.one("SELECT data FROM {read_links} WHERE token_hash = ?", [tokenHash]));
  }
  async listReadLinks(roomId: string) {
    return parseAll<ReadLink>(await this.all("SELECT data FROM {read_links} WHERE room_id = ? ORDER BY id", [roomId]));
  }

  // ----- items, links -----

  async getItem(id: string) {
    return parse<Item>(await this.one("SELECT data FROM {items} WHERE id = ?", [id]));
  }
  async listItems(roomId: string, q?: { kinds?: ItemKind[] }) {
    const params: unknown[] = [roomId];
    let kindSql = "";
    if (q?.kinds) {
      if (q.kinds.length === 0) return [];
      kindSql = ` AND kind IN (${marks(q.kinds.length)})`;
      params.push(...q.kinds);
    }
    return parseAll<Item>(await this.all(`SELECT data FROM {items} WHERE room_id = ?${kindSql} ORDER BY created_at, id`, params));
  }
  async listLinks(roomId: string) {
    return parseAll<Link>(await this.all("SELECT data FROM {links} WHERE room_id = ? ORDER BY seq, ord", [roomId]));
  }
  async linksFor(itemId: string) {
    return parseAll<Link>(await this.all("SELECT data FROM {links} WHERE from_id = ? OR to_id = ? ORDER BY seq, ord", [itemId, itemId]));
  }
  async nextNumber(roomId: string, kind: NumberKind) {
    const r = await this.one(COUNTER_SQL, [roomId, kind]);
    return Number(r?.last);
  }

  // ----- commit -----

  async commit(c: Commit): Promise<CommitResult> {
    try {
      return await this.tx((q) => this.commitIn(q, c));
    } catch (e) {
      if (e instanceof Abort) return e.result;
      if (isUniqueViolation(e)) return err("exists", "A record in this commit already exists.");
      throw e;
    }
  }

  private async commitIn(q: Conn, c: Commit): Promise<CommitResult> {
    const abort = (r: CommitResult & { ok: false }): never => {
      throw new Abort(r);
    };
    const itemRow = async (id: string) => (await q.all("SELECT data, room_id FROM {items} WHERE id = ?", [id]))[0];

    const room = await q.all("SELECT id FROM {rooms} WHERE id = ?", [c.roomId]);
    if (room.length === 0) return abort(err("not_found", `Room ${c.roomId} does not exist.`));

    // Take the room's event counter. The row stays locked until this transaction ends.
    const seq = Number((await q.all(COUNTER_SQL, [c.roomId, "event"]))[0]?.last);

    const created = new Map<string, Item>();
    for (const raw of c.create ?? []) {
      const v = validateItem(raw);
      if (!v.ok) return abort(v);
      const item = v.value;
      if (item.roomId !== c.roomId) return abort(invalid(`Item ${item.id} belongs to room ${item.roomId}, not ${c.roomId}.`));
      if (item.version !== 1) return abort(invalid(`New item ${item.id} must have version 1.`));
      if ((await itemRow(item.id)) || created.has(item.id)) return abort(err("exists", `Item ${item.id} already exists.`));
      created.set(item.id, item);
    }

    const updated = new Map<string, Item>();
    const expected = new Map<string, number>();
    for (const { item: raw, expectedVersion } of c.update ?? []) {
      const v = validateItem(raw);
      if (!v.ok) return abort(v);
      const next = v.value;
      const row = await itemRow(next.id);
      if (!row) return abort(err("not_found", `Item ${next.id} does not exist.`));
      const current = JSON.parse(row.data as string) as Item;
      if (current.roomId !== c.roomId || next.roomId !== c.roomId) return abort(invalid(`Item ${next.id} is not in room ${c.roomId}.`));
      if (current.version !== expectedVersion) {
        return abort(
          err(
            "conflict",
            `Item ${next.id} changed since you read it (stored version ${current.version}, you expected ${expectedVersion}). Read it again and retry.`,
          ),
        );
      }
      if (next.version !== expectedVersion + 1) return abort(invalid(`Updated item ${next.id} must have version ${expectedVersion + 1}.`));
      if (next.kind !== current.kind) return abort(invalid(`Item ${next.id} cannot change kind.`));
      if (next.createdAt !== current.createdAt || next.author.personId !== current.author.personId) {
        return abort(invalid(`Item ${next.id}: createdAt and author cannot change.`));
      }
      if (updated.has(next.id) || created.has(next.id)) return abort(invalid(`Item ${next.id} appears twice in one commit.`));
      updated.set(next.id, next);
      expected.set(next.id, expectedVersion);
    }

    const newLinks: Link[] = [];
    const linkKeys = new Set<string>();
    for (const raw of c.links ?? []) {
      const v = validateLink(raw);
      if (!v.ok) return abort(v);
      const link = v.value;
      if (link.roomId !== c.roomId) return abort(invalid(`Link ${link.id} belongs to room ${link.roomId}, not ${c.roomId}.`));
      for (const end of [link.fromId, link.toId]) {
        const endRoom = created.get(end)?.roomId ?? ((await itemRow(end))?.room_id as string | undefined);
        if (!endRoom) return abort(err("not_found", `Link ${link.id}: item ${end} does not exist.`));
        if (endRoom !== c.roomId) return abort(invalid(`Link ${link.id}: links cannot cross rooms (item ${end} is in another room).`));
      }
      const key = `${link.fromId}|${link.toId}|${link.kind}`;
      const dup = await q.all("SELECT 1 AS x FROM {links} WHERE id = ? OR (from_id = ? AND to_id = ? AND kind = ?)", [
        link.id,
        link.fromId,
        link.toId,
        link.kind,
      ]);
      if (dup.length > 0 || linkKeys.has(key)) return abort(err("exists", `Link ${link.fromId} ${link.kind} ${link.toId} already exists.`));
      linkKeys.add(key);
      newLinks.push(link);
    }

    // All checks passed: apply.
    for (const i of created.values()) {
      await q.run("INSERT INTO {items} (id, room_id, kind, number, version, created_at, updated_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
        i.id, i.roomId, i.kind, itemNumber(i), i.version, i.createdAt, i.updatedAt, json(i),
      ]);
    }
    for (const i of updated.values()) {
      const expectedVersion = expected.get(i.id)!;
      const changed = await q.run(
        "UPDATE {items} SET version = ?, number = ?, updated_at = ?, data = ? WHERE id = ? AND version = ?",
        [i.version, itemNumber(i), i.updatedAt, json(i), i.id, expectedVersion],
      );
      if (changed !== 1) {
        return abort(err("conflict", `Item ${i.id} changed since you read it (you expected version ${expectedVersion}). Read it again and retry.`));
      }
    }
    let ord = 0;
    for (const l of newLinks) {
      await q.run("INSERT INTO {links} (id, room_id, from_id, to_id, kind, seq, ord, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
        l.id, l.roomId, l.fromId, l.toId, l.kind, seq, ord++, json(l),
      ]);
    }

    const event: Event = {
      id: newId("evt"),
      roomId: c.roomId,
      seq,
      at: c.at,
      author: structuredClone(c.author),
      type: c.type,
      payload: {
        items: [...created.values(), ...updated.values()],
        links: newLinks,
        ...(c.meta ? { meta: structuredClone(c.meta) } : {}),
      },
    };
    await q.run("INSERT INTO {events} (id, room_id, seq, occurred_at, author_person_id, type, data) VALUES (?, ?, ?, ?, ?, ?, ?)", [
      event.id, event.roomId, event.seq, event.at, event.author.personId, event.type, json(event),
    ]);
    for (const kind of eventKinds(event)) {
      await q.run("INSERT INTO {event_kinds} (room_id, seq, kind) VALUES (?, ?, ?)", [event.roomId, event.seq, kind]);
    }
    return ok(event);
  }

  // ----- timeline and inbox -----

  async timeline(q: TimelineQuery): Promise<Event[]> {
    const limit = q.limit ?? 100;
    const where = ["e.room_id = ?", "e.seq > ?"];
    const params: unknown[] = [q.roomId, q.afterSeq ?? 0];
    if (q.authorPersonId) (where.push("e.author_person_id = ?"), params.push(q.authorPersonId));
    if (q.kinds) {
      if (q.kinds.length === 0) return [];
      where.push(`EXISTS (SELECT 1 FROM {event_kinds} k WHERE k.room_id = e.room_id AND k.seq = e.seq AND k.kind IN (${marks(q.kinds.length)}))`);
      params.push(...q.kinds);
    }
    params.push(limit);
    const rows = await this.all(
      `SELECT e.data FROM {events} e WHERE ${where.join(" AND ")} ORDER BY e.seq ${q.order === "desc" ? "DESC" : "ASC"} LIMIT ?`,
      params,
    );
    return parseAll<Event>(rows);
  }

  async inbox(q: InboxQuery): Promise<MessageItem[]> {
    const agentIds = (await this.listAgents({ personId: q.personId })).map((a) => a.id);
    const items = await this.listItems(q.roomId);
    const all = inboxFor(items, { personId: q.personId, agentIds });
    return q.limit ? all.slice(-q.limit) : all;
  }

  // ----- read cursors (private to each reader) -----
  async getReadCursor(roomId: string, readerId: string): Promise<number | null> {
    const row = await this.one("SELECT seq FROM {read_cursors} WHERE room_id = ? AND reader_id = ?", [roomId, readerId]);
    return row ? Number(row.seq) : null;
  }

  async setReadCursor(roomId: string, readerId: string, seq: number): Promise<void> {
    await this.run(
      `INSERT INTO {read_cursors} AS c (room_id, reader_id, seq) VALUES (?, ?, ?)
       ON CONFLICT (room_id, reader_id) DO UPDATE SET seq = excluded.seq WHERE excluded.seq > c.seq`,
      [roomId, readerId, seq],
    );
  }

  // ----- rate limits -----
  /** One statement, so concurrent hits cannot both take the last place. ISO times compare as text. */
  async hitRateLimit(key: string, windowSeconds: number, max: number, now: Date = new Date()) {
    const windowMs = windowSeconds * 1000;
    const cutoff = new Date(now.getTime() - windowMs).toISOString();
    const row = (await this.one(
      `INSERT INTO {rate_counters} AS c (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN c.window_start <= ? THEN 1 ELSE c.count + 1 END,
         window_start = CASE WHEN c.window_start <= ? THEN excluded.window_start ELSE c.window_start END
       RETURNING window_start, count`,
      [key, now.toISOString(), cutoff, cutoff],
    ))!;
    const allowed = Number(row.count) <= max;
    const left = Math.ceil((Date.parse(row.window_start as string) + windowMs - now.getTime()) / 1000);
    return { allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, left) };
  }
  async pruneRateLimits(before: Date): Promise<number> {
    return this.run("DELETE FROM {rate_counters} WHERE window_start < ?", [before.toISOString()]);
  }
}

/** Atomic counter: insert at 1 or add 1, and return the new value. Locks the row until the transaction ends. */
const COUNTER_SQL = `INSERT INTO {room_counters} AS c (room_id, kind, last) VALUES (?, ?, 1)
  ON CONFLICT (room_id, kind) DO UPDATE SET last = c.last + 1 RETURNING last`;

const itemNumber = (i: Item): number | null => ("number" in i ? i.number : null);

const toMembership = (r: Row): Membership => ({
  teamId: r.team_id as string,
  personId: r.person_id as string,
  role: r.role as Membership["role"],
});
