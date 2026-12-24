import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getStore = vi.fn();
vi.mock("@/server/store", () => ({ getStore: () => getStore() }));

const { GET } = await import("./route");

describe("GET /api/health", () => {
  // Braces matter: a function returned from beforeEach runs as a cleanup, which would call the mock.
  beforeEach(() => {
    getStore.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("answers 200 when the store answers a read", async () => {
    getStore.mockResolvedValue({ getTeamBySlug: async () => null });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, db: true });
  });

  it.each([
    ["the store cannot be opened", () => getStore.mockRejectedValue(new Error("password wrong for db.internal"))],
    ["the read fails", () => getStore.mockResolvedValue({ getTeamBySlug: async () => Promise.reject(new Error("relation rooms.teams")) })],
  ])("answers 503 with no error text when %s", async (_name, arrange) => {
    arrange();
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe('{"ok":true,"db":false}');
  });

  it("answers 503 when the read hangs", async () => {
    vi.useFakeTimers();
    getStore.mockResolvedValue({ getTeamBySlug: () => new Promise(() => {}) });
    const pending = GET();
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).status).toBe(503);
  });
});
