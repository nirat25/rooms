import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, type Store } from "@rooms/core";

let current: Store;
vi.mock("@/server/store", () => ({ getStore: async () => current }));

import { clientAddress, limit } from "./rate-limit";

beforeEach(() => {
  current = new MemoryStore();
  vi.stubEnv("ROOMS_RATE_LIMITS", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const tries = async (n: number, subject = "sam@acme.test") => {
  let last = await limit("signInEmail", subject);
  for (let i = 1; i < n; i++) last = await limit("signInEmail", subject);
  return last;
};

describe("limit", () => {
  it("refuses the try after the limit, for that subject only", async () => {
    expect((await tries(10)).allowed).toBe(true);
    const over = await limit("signInEmail", "sam@acme.test");
    expect(over.allowed).toBe(false);
    expect(over.retryAfterSeconds).toBeGreaterThan(0);
    expect((await limit("signInEmail", "ana@acme.test")).allowed).toBe(true);
    expect((await limit("signInAddress", "sam@acme.test")).allowed).toBe(true);
  });

  it("does not give the store the subject in clear", async () => {
    const hit = vi.spyOn(current, "hitRateLimit");
    await limit("signInEmail", "sam@acme.test");
    expect(hit.mock.calls[0]![0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("allows everything when ROOMS_RATE_LIMITS is off", async () => {
    vi.stubEnv("ROOMS_RATE_LIMITS", "off");
    expect((await tries(20)).allowed).toBe(true);
  });

  it("allows the try when the store fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(current, "hitRateLimit").mockRejectedValue(new Error("down"));
    expect(await limit("signInEmail", "sam@acme.test")).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(error).toHaveBeenCalled();
  });
});

describe("clientAddress", () => {
  it("takes the proxy headers in order", () => {
    const all = { "cf-connecting-ip": "1.1.1.1", "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3, 4.4.4.4" };
    expect(clientAddress(all)).toBe("1.1.1.1");
    expect(clientAddress(new Headers({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientAddress(new Headers({ "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("3.3.3.3");
    expect(clientAddress(undefined)).toBe("unknown");
  });
});
