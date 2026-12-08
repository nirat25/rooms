import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createPostgresStore, type PostgresStore } from "../src/postgres";

/** Connection string for a throwaway Postgres cluster. Never read from DATABASE_URL or any .env file. */
export const TEST_DATABASE_URL = process.env.ROOMS_TEST_DATABASE_URL;
export const hasPostgres = Boolean(TEST_DATABASE_URL);

export const randomSchema = () => `rooms_test_${randomBytes(6).toString("hex")}`;

export function newPool(): pg.Pool {
  if (!TEST_DATABASE_URL) throw new Error("ROOMS_TEST_DATABASE_URL is not set");
  return new pg.Pool({ connectionString: TEST_DATABASE_URL, max: 10 });
}

/** A store in a fresh random schema. `close()` drops the schema. The pool stays open (the caller owns it). */
export function freshPostgresStore(pool: pg.Pool): PostgresStore & { schema: string; close(): Promise<void> } {
  const schema = randomSchema();
  const store = createPostgresStore({ pool, schema }) as PostgresStore & { schema: string; close(): Promise<void> };
  store.schema = schema;
  store.close = async () => {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  };
  return store;
}

const tempDirs: string[] = [];
export function tempDbPath(): string {
  const dir = mkdtempSync(join(tmpdir(), "rooms-store-"));
  tempDirs.push(dir);
  return join(dir, "rooms.sqlite");
}
export function cleanTempDirs(): void {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
}
