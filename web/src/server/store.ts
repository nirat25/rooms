import { MemoryStore, type Store } from "@rooms/core";

/**
 * The one Store for this process. Kept on globalThis because the Next dev
 * server re-creates modules, which would drop module-level state.
 */
const g = globalThis as typeof globalThis & { __roomsStore?: Promise<Store> };

async function createStore(): Promise<Store> {
  // ORCHESTRATOR HOOK: choose the adapter from env here (SQLite file or
  // Postgres via DATABASE_URL, from packages/store). Until then: memory.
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
