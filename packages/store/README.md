# @rooms/store

SQLite and Postgres adapters for the `Store` interface in `@rooms/core`. Both run the same SQL (plain SQLite dialect that Postgres also accepts, so it stays compatible with Cloudflare D1) and both pass the core contract suite (`runStoreContract`).

## Entry points

There is no root barrel. Import the adapter you need:

```ts
import { createSqliteStore } from "@rooms/store/sqlite";
import { createPostgresStore } from "@rooms/store/postgres";
```

Importing the Postgres entry never loads `node:sqlite`, and the SQLite entry never loads `pg`. Nothing connects at import time.

- `createSqliteStore({ path, busyTimeoutMs?, autoMigrate? })`: `path` is a file or `":memory:"`. Uses the built-in `node:sqlite` (Node 22.13 or later). `close()` closes the database.
- `createPostgresStore({ pool, schema = "rooms", autoMigrate? })`: you create and own the `pg.Pool` and end it yourself. All tables go in `schema` (created if missing). The `public` schema is never touched. `schema` must match `[a-z_][a-z0-9_]*`.

Both return a core `Store` plus `migrate()`. Migrations run automatically before the first operation unless `autoMigrate: false`; call `await store.migrate()` to run them at startup.

## Tests

```sh
npm ci            # in ../core first, so zod resolves
npm test          # SQLite :memory:, SQLite file, adapter tests; Postgres suites skip without a database
npm run typecheck
```

The Postgres suites read `ROOMS_TEST_DATABASE_URL` and nothing else. They never read `DATABASE_URL` or any `.env*` file. Each test uses a fresh random schema (`rooms_test_<hex>`) and drops it afterwards. Without the variable the Postgres suites are skipped and a skip message is printed.

Run them against a throwaway local cluster:

```sh
S=$(mktemp -d)
export LC_ALL=en_US.UTF-8
initdb -D $S/pgdata -U rooms --auth=trust
pg_ctl -D $S/pgdata -o "-p 55432 -k $S -c listen_addresses=127.0.0.1" -l $S/pg.log -w start
createdb -h 127.0.0.1 -p 55432 -U rooms rooms_test
ROOMS_TEST_DATABASE_URL=postgres://rooms@127.0.0.1:55432/rooms_test npm test
pg_ctl -D $S/pgdata stop
```

(`initdb`, `pg_ctl` and `createdb` are in `/opt/homebrew/bin` on this Mac.) CI uses a `postgres:17` service container.

## Rooms and the people-only flag

A room's full JSON lives in `rooms.data`, so `peopleOnly` (optional boolean, absent means false) needs no new column or migration: old rows already read as not people-only. The contract suite (`people-only rooms`, `decision log`) runs on memory, SQLite and Postgres. The decision log (`decisionLog` in core) is built from Store calls (`listMemberships`, `listRooms`, `listItems`, `listLinks`, `timeline`), so all adapters share one implementation and one access check.

## Concurrency

- `commit` is one transaction. It first takes the room's event counter (`room_counters`, kind `event`) with an upsert, which locks that row until the transaction ends. Commits to one room therefore run one at a time, `seq` starts at 1 with no gaps, and rollbacks give the number back. Item updates also use `UPDATE ... WHERE id = ? AND version = ?` and check the row count.
- Postgres: row lock as above, read committed. Several processes and pools are safe.
- SQLite: `BEGIN IMMEDIATE` plus `busy_timeout` across processes. Inside one process a lock per database file makes connections take turns (`node:sqlite` blocks the thread, so two connections waiting on each other would hang).
- `nextNumber` is one `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` statement.

## Migrations

- SQL lives in `src/migrations.ts`, numbered, applied in order, recorded in `schema_migrations (version, name, applied_at)`.
- Append only. Never edit, renumber or delete a migration that has shipped; add a new one.
- Every statement must be idempotent (`IF NOT EXISTS`), and use only SQL both SQLite and Postgres accept. The only dialect difference allowed is the text column type.
- Table names are written as `{table}` and expanded to the schema-qualified name on Postgres.
- On Postgres, migrations take an advisory lock so two processes starting together do not race.
- Items, events and links keep their full JSON in a `data` text column; key fields are also real columns for indexes.
