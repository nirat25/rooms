import { MemoryStore, type Store } from "@rooms/core";

/**
 * The one Store for this process. Kept on globalThis because the Next dev
 * server re-creates modules, which would drop module-level state.
 *
 * Adapter choice (each adapter is loaded only in its own branch):
 * - DATABASE_URL set: Postgres, schema "rooms", one pg.Pool per process.
 * - else ROOMS_SQLITE_PATH set: SQLite file.
 * - else: memory (data is lost on restart).
 */
const g = globalThis as typeof globalThis & {
  __roomsStore?: Promise<Store>;
  __roomsPgPool?: import("pg").Pool;
};

function poolMax(): number {
  const n = Number.parseInt(process.env.DATABASE_POOL_MAX ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 5;
}

async function createStore(): Promise<Store> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    // One pool per process, shared across dev module reloads.
    const pool = g.__roomsPgPool ?? new Pool({ connectionString: url, max: poolMax() });
    g.__roomsPgPool = pool;
    const { createPostgresStore } = await import("@rooms/store/postgres");
    const store = createPostgresStore({ pool, schema: "rooms" });
    await store.migrate();
    return store;
  }
  const sqlitePath = process.env.ROOMS_SQLITE_PATH;
  if (sqlitePath) {
    const { createSqliteStore } = await import("@rooms/store/sqlite");
    const store = createSqliteStore({ path: sqlitePath });
    await store.migrate();
    return store;
  }
  if (process.env.NODE_ENV === "production") {
    // A memory store in production would lose every write on restart. Refuse instead.
    throw new Error("No database configured: set DATABASE_URL (Postgres) or ROOMS_SQLITE_PATH (SQLite).");
  }
  return new MemoryStore();
}

export function getStore(): Promise<Store> {
  if (!g.__roomsStore) {
    const p = createStore().catch((e) => {
      // Never keep a rejected promise: the next call must try again.
      if (g.__roomsStore === p) delete g.__roomsStore;
      throw e;
    });
    g.__roomsStore = p;
  }
  return g.__roomsStore;
}
