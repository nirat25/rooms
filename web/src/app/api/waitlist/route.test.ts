import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@rooms/core";
import { POST } from "./route";

const g = globalThis as typeof globalThis & { __roomsStore?: Promise<MemoryStore>; __roomsWaitlistHits?: Map<string, number[]> };
let store: MemoryStore;

const call = (body: unknown, ip = "1.1.1.1") =>
  POST(
    new Request("http://localhost/api/waitlist", {
      method: "POST",
      headers: { "x-forwarded-for": ip, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  store = new MemoryStore();
  g.__roomsStore = Promise.resolve(store);
  delete g.__roomsWaitlistHits;
  vi.stubEnv("ROOMS_PUBLIC_SITE", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete g.__roomsStore;
});

describe("POST /api/waitlist", () => {
  it("stores a normalised email and answers ok", async () => {
    const r = await call({ email: "  Ada@Example.COM " });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(await store.countWaitlist()).toBe(1);
    expect(await store.addWaitlistEmail("ada@example.com", "x")).toBe("exists");
  });

  it("answers the same for a repeat email", async () => {
    await call({ email: "a@example.com" });
    const r = await call({ email: "A@example.com" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(await store.countWaitlist()).toBe(1);
  });

  it("rejects a bad email with 400", async () => {
    const bodies = [{ email: "nope" }, { email: "" }, {}, { email: 5 }, { email: `${"a".repeat(250)}@x.io` }, "{not json"];
    for (const [i, body] of bodies.entries()) {
      const r = await call(body, `2.2.2.${i}`);
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "Enter a valid email." });
    }
    expect(await store.countWaitlist()).toBe(0);
  });

  it("honeypot: answers ok and stores nothing", async () => {
    const r = await call({ email: "bot@example.com", website: "http://spam.test" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(await store.countWaitlist()).toBe(0);
  });

  it("limits one address to 5 tries in 10 minutes", async () => {
    for (let i = 0; i < 5; i++) expect((await call({ email: `u${i}@example.com` }, "9.9.9.9")).status).toBe(200);
    const r = await call({ email: "u6@example.com" }, "9.9.9.9");
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "Too many tries. Try again later." });
    expect((await call({ email: "other@example.com" }, "8.8.8.8")).status).toBe(200);
  });

  it("is 404 when the public site flag is off", async () => {
    vi.stubEnv("ROOMS_PUBLIC_SITE", "");
    const r = await call({ email: "a@example.com" });
    expect(r.status).toBe(404);
    expect(await store.countWaitlist()).toBe(0);
  });
});
