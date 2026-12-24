import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, commands, type Person } from "@rooms/core";
import { seed, type Seed } from "@rooms/core/testing/fixtures";

let viewer: Person | null = null;

vi.mock("@/server/access", () => ({
  currentPerson: async () => viewer,
}));

import { GET } from "./route";

const g = globalThis as typeof globalThis & { __roomsStore?: Promise<MemoryStore> };
let store: MemoryStore;
let s: Seed;

const call = (query: string, headers: Record<string, string> = {}) =>
  GET(new Request(`http://localhost/api/rooms/rev${query}`, { headers }));

beforeEach(async () => {
  store = new MemoryStore();
  s = await seed(store);
  g.__roomsStore = Promise.resolve(store);
  viewer = s.sam;
});

afterEach(() => {
  viewer = null;
  delete g.__roomsStore;
});

describe("GET /api/rooms/rev", () => {
  it("returns 401 when signed out", async () => {
    viewer = null;
    const r = await call("?team=acme&room=launch");
    expect(r.status).toBe(401);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ error: "unauthorized" });
  });

  it("returns 400 when team or room query params are missing", async () => {
    for (const q of ["", "?team=acme", "?room=launch", "?team=%20&room=launch"]) {
      const r = await call(q);
      expect(r.status).toBe(400);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(await r.json()).toEqual({ error: "invalid_request" });
    }
  });

  it("returns 404 when the room does not exist or viewer is not a member", async () => {
    expect((await call("?team=acme&room=nope")).status).toBe(404);
    viewer = s.ana; // in acme, not in launch
    expect((await call("?team=acme&room=launch")).status).toBe(404);
    viewer = s.eve; // different team
    expect((await call("?team=acme&room=launch")).status).toBe(404);
  });

  it("returns 200 with ETag, 304 when If-None-Match matches, and 200 with a new rev after a write", async () => {
    const r1 = await call("?team=acme&room=launch");
    expect(r1.status).toBe(200);
    expect(r1.headers.get("cache-control")).toBe("no-store");
    const etag1 = r1.headers.get("etag");
    expect(etag1).toMatch(/^W\/"r1-0-/);
    const body1 = (await r1.json()) as { rev: string };
    expect(etag1).toBe(`W/"${body1.rev}"`);

    const r304 = await call("?team=acme&room=launch", { "if-none-match": etag1! });
    expect(r304.status).toBe(304);
    expect(r304.headers.get("etag")).toBe(etag1);
    expect(r304.headers.get("cache-control")).toBe("no-store");
    expect(await r304.text()).toBe("");

    const post = await commands.postItem(s.ctx, s.launch.id, s.devAuthor, {
      kind: "message",
      body: "New message from agent",
    });
    expect(post.ok).toBe(true);

    const r2 = await call("?team=acme&room=launch", { "if-none-match": etag1! });
    expect(r2.status).toBe(200);
    const etag2 = r2.headers.get("etag");
    const body2 = (await r2.json()) as { rev: string };
    expect(body2.rev).not.toBe(body1.rev);
    expect(etag2).not.toBe(etag1);
  });
});
