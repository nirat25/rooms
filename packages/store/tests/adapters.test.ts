/**
 * Adapter-specific behaviour the shared contract cannot see: two connections
 * (or two pools) racing on one database, migrations, and entry-point isolation.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterAll, describe, expect, it } from "vitest";
import { commands, type Store, type TaskItem } from "@rooms/core";
import { seed } from "../../core/src/testing/fixtures";
import { createPostgresStore } from "../src/postgres";
import { createSqliteStore } from "../src/sqlite";
import { cleanTempDirs, hasPostgres, newPool, randomSchema, tempDbPath } from "./helpers";

type Migratable = Store & { migrate(): Promise<void> };

interface Pair {
  a: Migratable;
  b: Migratable;
  /** Names of the applied migrations, read straight from the database. */
  appliedMigrations(): Promise<number[]>;
  cleanup(): Promise<void>;
}

const backends: Array<{ name: string; skip?: boolean; open(): Promise<Pair> }> = [
  {
    name: "sqlite (two connections, one file)",
    async open() {
      const path = tempDbPath();
      const a = createSqliteStore({ path });
      const b = createSqliteStore({ path });
      return {
        a,
        b,
        appliedMigrations: async () => {
          const db = new DatabaseSync(path);
          try {
            return (db.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as Array<{ version: number }>).map((r) => r.version);
          } finally {
            db.close();
          }
        },
        cleanup: async () => {
          await a.close?.();
          await b.close?.();
        },
      };
    },
  },
  {
    name: "postgres (two pools, one schema)",
    skip: !hasPostgres,
    async open() {
      const poolA = newPool();
      const poolB = newPool();
      const schema = randomSchema();
      return {
        a: createPostgresStore({ pool: poolA, schema }),
        b: createPostgresStore({ pool: poolB, schema }),
        appliedMigrations: async () =>
          (await poolA.query(`SELECT version FROM "${schema}".schema_migrations ORDER BY version`)).rows.map((r: { version: number }) => r.version),
        cleanup: async () => {
          await poolA.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
          await poolA.end();
          await poolB.end();
        },
      };
    },
  },
];

afterAll(cleanTempDirs);

for (const backend of backends) {
  describe.skipIf(backend.skip)(`adapter: ${backend.name}`, () => {
    const pairs: Pair[] = [];
    afterAll(async () => {
      for (const p of pairs) await p.cleanup();
    });
    async function open() {
      const p = await backend.open();
      pairs.push(p);
      return p;
    }

    it("migrations are idempotent: running them twice, from two stores, applies each once", async () => {
      const { a, b, appliedMigrations } = await open();
      await a.migrate();
      await a.migrate();
      await Promise.all([a.migrate(), b.migrate()]);
      expect(await appliedMigrations()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    it("concurrent first use from two stores migrates safely", async () => {
      const { a, b } = await open();
      const [x, y] = await Promise.all([a.getTeam("none"), b.getTeam("none")]);
      expect(x).toBeNull();
      expect(y).toBeNull();
    });

    it("two connections claim the same task: exactly one wins and exactly one task.claimed event is written", async () => {
      const { a, b } = await open();
      const s = await seed(a);
      const ctxB = { ...s.ctx, store: b };
      for (let round = 0; round < 15; round++) {
        const posted = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: `Race ${round}` });
        if (!posted.ok) throw new Error(posted.errors.join("; "));
        const id = posted.value.item.id;
        const [ra, rb] = await Promise.all([
          commands.claimTask(s.ctx, id, s.samAuthor),
          commands.claimTask(ctxB, id, s.devAuthor),
        ]);
        expect([ra.ok, rb.ok].filter(Boolean).length).toBe(1);
        const loser = ra.ok ? rb : ra;
        expect(loser.ok).toBe(false);
        const stored = (await a.getItem(id)) as TaskItem;
        expect(stored.version).toBe(2);
        expect(stored.claim?.by).toEqual(ra.ok ? s.samAuthor : s.devAuthor);
        const claimed = (await b.timeline({ roomId: s.launch.id, limit: 1000 })).filter(
          (e) => e.type === "task.claimed" && e.payload.items[0]?.id === id,
        );
        expect(claimed.length).toBe(1);
      }
    });

    it("event seq has no gaps and no repeats when two connections commit to one room at once", async () => {
      const { a, b } = await open();
      const s = await seed(a);
      const ctxB = { ...s.ctx, store: b };
      const posts = Array.from({ length: 40 }, (_, i) =>
        commands.postItem(i % 2 ? s.ctx : ctxB, s.launch.id, s.samAuthor, { kind: "message", body: `m${i}` }),
      );
      const results = await Promise.all(posts);
      expect(results.every((r) => r.ok)).toBe(true);
      const events = await a.timeline({ roomId: s.launch.id, limit: 1000 });
      expect(events.map((e) => e.seq)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    });

    it("numbers stay unique when two connections ask at once", async () => {
      const { a, b } = await open();
      const s = await seed(a);
      const nums = await Promise.all(Array.from({ length: 30 }, (_, i) => (i % 2 ? a : b).nextNumber(s.launch.id, "task")));
      expect(new Set(nums).size).toBe(30);
      expect(Math.max(...nums)).toBe(30);
    });

    it("a decision round-trips through the store", async () => {
      const { a, b } = await open();
      const s = await seed(a);
      const posted = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, {
        kind: "decision",
        title: "Pricing",
        options: [
          { title: "Monthly", summary: "Pay monthly" },
          { title: "Annual", summary: "Pay yearly" },
        ],
      });
      if (!posted.ok) throw new Error(posted.errors.join("; "));
      const id = posted.value.item.id;
      const cut = await commands.cutOption(s.ctx, id, s.samAuthor, "o2", "Too costly up front");
      expect(cut.ok).toBe(true);
      expect((await commands.setAgreement(s.ctx, id, s.devAuthor, "agrees", "Fine by me")).ok).toBe(true);
      const decided = await commands.decide(s.ctx, id, s.samAuthor, "o1");
      if (!decided.ok) throw new Error(decided.errors.join("; "));

      // Read back through a different connection: exactly what was committed.
      const stored = await b.getItem(id);
      expect(stored).toEqual(decided.value.item);
      expect(stored?.kind === "decision" && stored.status).toBe("decided");
      expect(stored?.kind === "decision" && stored.options.find((o) => o.id === "o2")?.cut?.reason).toBe("Too costly up front");
      expect(stored?.kind === "decision" && stored.agreement).toEqual([{ personId: s.dev.id, stance: "agrees", note: "Fine by me", agentId: s.devAgent.id }]);
      const last = (await b.timeline({ roomId: s.launch.id, order: "desc", limit: 1 }))[0];
      expect(last?.type).toBe("decision.decided");
    });

    it("a failed commit leaves no event and does not consume a seq", async () => {
      const { a } = await open();
      const s = await seed(a);
      const t = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "T" });
      if (!t.ok) throw new Error("post");
      const item = t.value.item;
      const bad = await a.commit({
        roomId: s.launch.id, type: "task.claimed", author: s.samAuthor, at: item.updatedAt,
        update: [{ item: { ...item, version: 9 }, expectedVersion: 1 }],
      });
      expect(bad.ok).toBe(false);
      const next = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "message", body: "after" });
      expect(next.ok).toBe(true);
      expect((await a.timeline({ roomId: s.launch.id })).map((e) => e.seq)).toEqual([1, 2]);
    });
  });
}

describe.skipIf(!hasPostgres)("postgres: schema isolation", () => {
  it("creates its tables only in the configured schema and leaves public untouched", async () => {
    const pool = newPool();
    const schema = randomSchema();
    try {
      const publicTables = async () =>
        (await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1")).rows.map(
          (r: { table_name: string }) => r.table_name,
        );
      const before = await publicTables();
      const store = createPostgresStore({ pool, schema });
      await store.migrate();
      expect(await publicTables()).toEqual(before);
      const own = (
        await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY 1", [schema])
      ).rows.map((r: { table_name: string }) => r.table_name);
      expect(own).toEqual(
        expect.arrayContaining(["agents", "event_kinds", "events", "items", "links", "memberships", "people", "room_counters", "rooms", "schema_migrations", "teams"]),
      );
    } finally {
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await pool.end();
    }
  });

  it("rejects a schema name that is not a plain lowercase identifier", () => {
    const pool = newPool();
    try {
      expect(() => createPostgresStore({ pool, schema: 'x"; DROP SCHEMA public; --' })).toThrow(/Invalid schema name/);
    } finally {
      void pool.end();
    }
  });
});

describe("entry points", () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const importsOf = (text: string) => [...text.matchAll(/^\s*import\s[^;]*?from\s+"([^"]+)"/gms)].map((m) => m[1]);

  it("the Postgres entry never loads node:sqlite, and the SQLite entry never loads pg", () => {
    for (const f of ["postgres.ts", "sql-store.ts", "migrations.ts"]) expect(importsOf(src(f))).not.toContain("node:sqlite");
    for (const f of ["sqlite.ts", "sql-store.ts", "migrations.ts"]) expect(importsOf(src(f))).not.toContain("pg");
    // postgres.ts may import pg for types only.
    expect(src("postgres.ts")).not.toMatch(/^import\s+(?!type)[^;]*from\s+"pg"/m);
  });

  it("creating a SQLite store opens no pool and a closed :memory: store can be reopened fresh", async () => {
    const store = createSqliteStore({ path: ":memory:" });
    await store.close();
    const again = createSqliteStore({ path: ":memory:" });
    expect(await again.getTeam("x")).toBeNull();
    await again.close();
  });
});
