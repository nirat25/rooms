/**
 * Versioned migrations, shared by both adapters. Plain SQL that SQLite (and so
 * Cloudflare D1) and Postgres both accept. Differences are limited to the text
 * column type: Postgres columns use the "C" collation so string order and
 * equality match JavaScript and SQLite (byte order).
 *
 * Rules (see README):
 * - Append only. Never edit or renumber a migration that has shipped.
 * - Every statement is idempotent (IF NOT EXISTS).
 * - `{table}` tokens are replaced with the (schema-qualified) table name.
 * - One statement per array entry.
 */
export type Dialect = "sqlite" | "postgres";

export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

export function migrations(dialect: Dialect): Migration[] {
  const T = dialect === "postgres" ? 'TEXT COLLATE "C"' : "TEXT";
  const TS = dialect === "postgres" ? "TIMESTAMPTZ" : "TEXT";
  return [
    {
      version: 1,
      name: "initial",
      statements: [
        `CREATE TABLE IF NOT EXISTS {teams} (
           id ${T} PRIMARY KEY,
           slug ${T} NOT NULL UNIQUE,
           data ${T} NOT NULL
         )`,
        `CREATE TABLE IF NOT EXISTS {people} (
           id ${T} PRIMARY KEY,
           email ${T} NOT NULL,
           data ${T} NOT NULL
         )`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_people_email ON {people} (lower(email))`,
        `CREATE TABLE IF NOT EXISTS {password_hashes} (
           person_id ${T} PRIMARY KEY,
           hash ${T} NOT NULL
         )`,
        `CREATE TABLE IF NOT EXISTS {memberships} (
           team_id ${T} NOT NULL,
           person_id ${T} NOT NULL,
           role ${T} NOT NULL,
           PRIMARY KEY (team_id, person_id)
         )`,
        `CREATE INDEX IF NOT EXISTS idx_memberships_person ON {memberships} (person_id)`,
        `CREATE TABLE IF NOT EXISTS {rooms} (
           id ${T} PRIMARY KEY,
           team_id ${T} NOT NULL,
           slug ${T} NOT NULL,
           data ${T} NOT NULL,
           UNIQUE (team_id, slug)
         )`,
        `CREATE TABLE IF NOT EXISTS {room_members} (
           room_id ${T} NOT NULL,
           person_id ${T} NOT NULL,
           PRIMARY KEY (room_id, person_id)
         )`,
        `CREATE TABLE IF NOT EXISTS {agents} (
           id ${T} PRIMARY KEY,
           person_id ${T} NOT NULL,
           team_id ${T} NOT NULL,
           token_hash ${T} NOT NULL UNIQUE,
           data ${T} NOT NULL
         )`,
        `CREATE INDEX IF NOT EXISTS idx_agents_person ON {agents} (person_id)`,
        `CREATE INDEX IF NOT EXISTS idx_agents_team ON {agents} (team_id)`,
        `CREATE TABLE IF NOT EXISTS {read_links} (
           id ${T} PRIMARY KEY,
           room_id ${T} NOT NULL,
           token_hash ${T} NOT NULL UNIQUE,
           data ${T} NOT NULL
         )`,
        `CREATE INDEX IF NOT EXISTS idx_read_links_room ON {read_links} (room_id)`,
        // Items. data holds the full item JSON, so getItem returns exactly what was committed.
        `CREATE TABLE IF NOT EXISTS {items} (
           id ${T} PRIMARY KEY,
           room_id ${T} NOT NULL,
           kind ${T} NOT NULL,
           number INTEGER,
           version INTEGER NOT NULL,
           created_at ${T} NOT NULL,
           updated_at ${T} NOT NULL,
           data ${T} NOT NULL
         )`,
        `CREATE INDEX IF NOT EXISTS idx_items_room_created ON {items} (room_id, created_at, id)`,
        `CREATE INDEX IF NOT EXISTS idx_items_room_kind ON {items} (room_id, kind)`,
        // Links. seq and ord record creation order (event seq, then position in that commit).
        `CREATE TABLE IF NOT EXISTS {links} (
           id ${T} PRIMARY KEY,
           room_id ${T} NOT NULL,
           from_id ${T} NOT NULL,
           to_id ${T} NOT NULL,
           kind ${T} NOT NULL,
           seq INTEGER NOT NULL,
           ord INTEGER NOT NULL,
           data ${T} NOT NULL,
           UNIQUE (from_id, to_id, kind)
         )`,
        `CREATE INDEX IF NOT EXISTS idx_links_room ON {links} (room_id, seq, ord)`,
        `CREATE INDEX IF NOT EXISTS idx_links_to ON {links} (to_id)`,
        // Events: the append-only room log. data holds the full event JSON.
        `CREATE TABLE IF NOT EXISTS {events} (
           id ${T} PRIMARY KEY,
           room_id ${T} NOT NULL,
           seq INTEGER NOT NULL,
           occurred_at ${T} NOT NULL,
           author_person_id ${T} NOT NULL,
           type ${T} NOT NULL,
           data ${T} NOT NULL,
           UNIQUE (room_id, seq)
         )`,
        `CREATE INDEX IF NOT EXISTS idx_events_author ON {events} (room_id, author_person_id, seq)`,
        // One row per item kind (or "link") an event touched, for the timeline kinds filter.
        `CREATE TABLE IF NOT EXISTS {event_kinds} (
           room_id ${T} NOT NULL,
           seq INTEGER NOT NULL,
           kind ${T} NOT NULL,
           PRIMARY KEY (room_id, seq, kind)
         )`,
        `CREATE INDEX IF NOT EXISTS idx_event_kinds_kind ON {event_kinds} (room_id, kind, seq)`,
        // Counters: kind is "task" or "decision" (human numbers) or "event" (per-room seq).
        `CREATE TABLE IF NOT EXISTS {room_counters} (
           room_id ${T} NOT NULL,
           kind ${T} NOT NULL,
           last INTEGER NOT NULL,
           PRIMARY KEY (room_id, kind)
         )`,
      ],
    },
    {
      version: 2,
      name: "oauth",
      statements: [
        `CREATE TABLE IF NOT EXISTS {oauth_clients} (
           id ${T} PRIMARY KEY,
           data ${T} NOT NULL
         )`,
        `CREATE TABLE IF NOT EXISTS {oauth_grants} (
           id ${T} PRIMARY KEY,
           person_id ${T} NOT NULL,
           team_id ${T} NOT NULL,
           data ${T} NOT NULL
         )`,
        `CREATE INDEX IF NOT EXISTS idx_oauth_grants_person ON {oauth_grants} (person_id, team_id)`,
        // Codes and tokens: only the SHA-256 hash is stored. used_at is the atomic "spent" flag.
        `CREATE TABLE IF NOT EXISTS {oauth_codes} (
           hash ${T} PRIMARY KEY,
           expires_at ${T} NOT NULL,
           used_at ${T},
           data ${T} NOT NULL
         )`,
        `CREATE TABLE IF NOT EXISTS {oauth_tokens} (
           hash ${T} PRIMARY KEY,
           expires_at ${T} NOT NULL,
           used_at ${T},
           data ${T} NOT NULL
         )`,
      ],
    },
    {
      version: 3,
      name: "waitlist",
      statements: [
        `CREATE TABLE IF NOT EXISTS {waitlist} (
           email ${T} PRIMARY KEY,
           created_at ${TS} NOT NULL
         )`,
      ],
    },
    {
      version: 4,
      name: "invites",
      statements: [
        `CREATE TABLE IF NOT EXISTS {team_invites} (
           team_id ${T} NOT NULL,
           email ${T} NOT NULL,
           data ${T} NOT NULL,
           PRIMARY KEY (team_id, email)
         )`,
        `CREATE INDEX IF NOT EXISTS idx_team_invites_email ON {team_invites} (email)`,
        `CREATE TABLE IF NOT EXISTS {app_settings} (
           key ${T} PRIMARY KEY,
           value ${T} NOT NULL
         )`,
      ],
    },
    {
      version: 5,
      name: "read_cursors",
      statements: [
        // One private "last seen" event seq per reader (agent or person) per room.
        `CREATE TABLE IF NOT EXISTS {read_cursors} (
           room_id ${T} NOT NULL,
           reader_id ${T} NOT NULL,
           seq INTEGER NOT NULL,
           PRIMARY KEY (room_id, reader_id)
         )`,
      ],
    },
    {
      version: 6,
      name: "rate_counters",
      statements: [
        `CREATE TABLE IF NOT EXISTS {rate_counters} (
           key ${T} PRIMARY KEY,
           window_start ${T} NOT NULL,
           count INTEGER NOT NULL
         )`,
      ],
    },
    {
      version: 7,
      name: "audit_events",
      statements: [
        `CREATE TABLE IF NOT EXISTS {audit_events} (
           id ${T} PRIMARY KEY,
           team_id ${T} NOT NULL,
           at ${T} NOT NULL,
           data ${T} NOT NULL
         )`,
        `CREATE INDEX IF NOT EXISTS idx_audit_events_team ON {audit_events} (team_id, at)`,
      ],
    },
  ];
}
