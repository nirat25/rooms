import { MemoryStore, type Store } from "@rooms/core";
import { withNotifications } from "./notify";

/**
 * The one Store for this process. Kept on globalThis because the Next dev
 * server re-creates modules, which would drop module-level state.
 *
 * Adapter choice (each adapter is loaded only in its own branch):
 * - DATABASE_URL set: Postgres, schema "rooms", one pg.Pool per process.
 * - else ROOMS_SQLITE_PATH set: SQLite file.
 * - else: memory (data is lost on restart).
 *
 * On Cloudflare Workers a socket belongs to the request that opened it, so
 * there is no process pool: each request gets its own, and only Postgres
 * works (the HYPERDRIVE binding, else DATABASE_URL).
 */
const g = globalThis as typeof globalThis & {
  __roomsStore?: Promise<Store>;
  __roomsPgPool?: import("pg").Pool;
  /** Workers only: the schema is current. A flag, never a promise: requests must not share I/O. */
  __roomsMigrated?: boolean;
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

/** Workers only: one Store per request, keyed by that request's execution context. */
const perRequest = new WeakMap<object, Promise<Store>>();

async function createWorkersStore(url: string): Promise<Store> {
  const { Pool } = await import("pg");
  // No idle timer: the runtime closes the sockets when the request ends.
  // Small cap: every concurrent request has its own pool, and a Worker allows six open connections.
  const pool = new Pool({ connectionString: url, max: Math.min(poolMax(), 3), idleTimeoutMillis: 0 });
  pool.on("error", (e) => console.error("Postgres connection error:", e.message));
  const { createPostgresStore } = await import("@rooms/store/postgres");
  const store = createPostgresStore({ pool, schema: "rooms", autoMigrate: false });
  if (!g.__roomsMigrated) {
    await store.migrate();
    g.__roomsMigrated = true;
  }
  return store;
}

async function getWorkersStore(): Promise<Store> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env, ctx } = getCloudflareContext();
  let store = perRequest.get(ctx);
  if (!store) {
    const url = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL;
    if (!url) throw new Error("No database configured: add a HYPERDRIVE binding or set DATABASE_URL (Postgres).");
    store = createWorkersStore(url).then(withNotifications).catch((e) => {
      perRequest.delete(ctx);
      throw e;
    });
    perRequest.set(ctx, store);
  }
  return store;
}

export function getStore(): Promise<Store> {
  if (globalThis.navigator?.userAgent === "Cloudflare-Workers") return getWorkersStore();
  if (!g.__roomsStore) {
    const p = createStore().then(withNotifications).catch((e) => {
      // Never keep a rejected promise: the next call must try again.
      if (g.__roomsStore === p) delete g.__roomsStore;
      throw e;
    });
    g.__roomsStore = p;
  }
  return g.__roomsStore;
}
