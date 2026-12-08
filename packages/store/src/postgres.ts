/**
 * Postgres adapter on an injected `pg.Pool`. Entry point: `@rooms/store/postgres`.
 * Nothing here loads `node:sqlite`, and it never creates a pool: the caller
 * owns the pool and its lifetime. All tables live in one schema (default
 * "rooms"); the `public` schema is never touched.
 */
import type { Pool, PoolClient } from "pg";
import type { Store } from "@rooms/core";
import { SqlStore, type Conn, type Driver, type Row, type SqlStoreOptions } from "./sql-store";

export interface PostgresStoreOptions extends SqlStoreOptions {
  pool: Pool;
  /** Postgres schema for every table. Default "rooms". Lowercase letters, digits and underscores. */
  schema?: string;
}

export type PostgresStore = Store & { migrate(): Promise<void> };

type Queryable = Pick<Pool | PoolClient, "query">;

/** Turn `?` placeholders into `$1, $2, ...`. The SQL in this package has no other `?`. */
function numbered(sql: string): string {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

function connOf(q: Queryable): Conn {
  return {
    all: async (sql, params) => (await q.query(numbered(sql), params ?? [])).rows as Row[],
    run: async (sql, params) => (await q.query(numbered(sql), params ?? [])).rowCount ?? 0,
  };
}

/** Create a Store on the pool. Migrations run before the first operation unless `autoMigrate` is false. */
export function createPostgresStore(opts: PostgresStoreOptions): PostgresStore {
  const schema = opts.schema ?? "rooms";
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
    throw new Error(`Invalid schema name "${schema}": use lowercase letters, digits and underscores.`);
  }
  const { pool } = opts;
  const base = connOf(pool);
  const driver: Driver = {
    dialect: "postgres",
    prefix: `"${schema}".`,
    all: base.all,
    run: base.run,
    tx: async (fn) => {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("BEGIN");
        const r = await fn(connOf(client));
        await client.query("COMMIT");
        return r;
      } catch (e) {
        try {
          await client.query("ROLLBACK");
        } catch {
          broken = true; // drop a connection we could not roll back
        }
        throw e;
      } finally {
        client.release(broken ? true : undefined);
      }
    },
  };
  return new SqlStore(driver, opts) as PostgresStore;
}
