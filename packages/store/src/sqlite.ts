/**
 * SQLite adapter on the built-in `node:sqlite`. Entry point: `@rooms/store/sqlite`.
 * Nothing here loads `pg`. No connection opens until `createSqliteStore` is called.
 */
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { resolve } from "node:path";
import type { Store } from "@rooms/core";
import { SqlStore, type Conn, type Driver, type Row, type SqlStoreOptions } from "./sql-store";

export interface SqliteStoreOptions extends SqlStoreOptions {
  /** File path, or ":memory:" for a private in-memory database. */
  path: string;
  /** How long to wait for another connection's write lock. Default 5000 ms. */
  busyTimeoutMs?: number;
}

export type SqliteStore = Store & { migrate(): Promise<void>; close(): Promise<void> };

/** A promise-chain lock: one holder at a time, FIFO. */
class Mutex {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(fn: () => Promise<T> | T): Promise<T> {
    const result = this.tail.then(fn);
    this.tail = result.catch(() => undefined);
    return result;
  }
}

/**
 * One lock per database file for the whole process. `node:sqlite` calls block
 * the thread, so two connections to one file in one process must never wait on
 * each other's open transaction: the lock makes them take turns. Across
 * processes, `BEGIN IMMEDIATE` plus the busy timeout does the same job.
 */
const fileLocks = new Map<string, Mutex>();
function lockFor(path: string): Mutex {
  if (path === ":memory:" || path === "") return new Mutex();
  const key = resolve(path);
  let m = fileLocks.get(key);
  if (!m) fileLocks.set(key, (m = new Mutex()));
  return m;
}

function openDriver(opts: SqliteStoreOptions): Driver {
  const db = new DatabaseSync(opts.path);
  db.exec(`PRAGMA busy_timeout = ${Math.trunc(opts.busyTimeoutMs ?? 5000)}`);
  if (opts.path !== ":memory:" && opts.path !== "") db.exec("PRAGMA journal_mode = WAL");
  const lock = lockFor(opts.path);
  const cache = new Map<string, StatementSync>();
  const stmt = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = db.prepare(sql)));
    return s;
  };
  type Param = null | number | bigint | string;
  const bind = (params: unknown[] = []) => params.map((p) => (p === undefined ? null : p)) as Param[];

  const syncConn = {
    all: (sql: string, params?: unknown[]) => stmt(sql).all(...bind(params)) as Row[],
    run: (sql: string, params?: unknown[]) => Number(stmt(sql).run(...bind(params)).changes),
  };
  const inTx: Conn = {
    all: async (sql, params) => syncConn.all(sql, params),
    run: async (sql, params) => syncConn.run(sql, params),
  };

  return {
    dialect: "sqlite",
    prefix: "",
    // Top-level calls wait for any open transaction, so they never read uncommitted rows.
    all: (sql, params) => lock.run(() => syncConn.all(sql, params)),
    run: (sql, params) => lock.run(() => syncConn.run(sql, params)),
    tx: (fn) =>
      lock.run(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const r = await fn(inTx);
          db.exec("COMMIT");
          return r;
        } catch (e) {
          try {
            db.exec("ROLLBACK");
          } catch {
            // the original error is the one that matters
          }
          throw e;
        }
      }),
    close: async () => {
      await lock.run(() => {
        cache.clear();
        db.close();
      });
    },
  };
}

/** Open (or create) a SQLite database and return a Store. Migrations run before the first operation unless `autoMigrate` is false. */
export function createSqliteStore(opts: SqliteStoreOptions): SqliteStore {
  return new SqlStore(openDriver(opts), opts) as SqliteStore;
}
