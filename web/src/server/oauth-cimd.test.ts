import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CIMD_MAX_BYTES, fetchClientMetadataDocument } from "./oauth-cimd";

const ID = "https://app.example.com/client.json";
const stubFetch = (impl: (url: string, init: RequestInit) => Promise<Response>) => {
  const f = vi.fn(impl);
  vi.stubGlobal("fetch", f);
  return f;
};

beforeEach(() => vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("client metadata fetch on Workers", () => {
  it("returns the body of a 200 answer, without following redirects", async () => {
    const f = stubFetch(async () => new Response('{"a":1}'));
    expect(await fetchClientMetadataDocument(ID)).toEqual({ ok: true, text: '{"a":1}' });
    expect(f.mock.calls[0]![0]).toBe(ID);
    expect(f.mock.calls[0]![1]).toMatchObject({ redirect: "manual", headers: { accept: "application/json", "user-agent": "Rooms-OAuth/1" } });
  });

  it.each([404, 201, 302])("refuses status %i", async (status) => {
    stubFetch(async () => new Response("x", { status, headers: { location: "https://other.example.com/" } }));
    expect(await fetchClientMetadataDocument(ID)).toEqual({ ok: false, description: `The client metadata document answered ${status}.` });
  });

  it("stops reading past the size cap", async () => {
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (c) => c.enqueue(new Uint8Array(CIMD_MAX_BYTES / 2 + 1)),
      cancel: () => void (cancelled = true),
    });
    stubFetch(async () => new Response(endless));
    expect(await fetchClientMetadataDocument(ID)).toEqual({ ok: false, description: "The client metadata document is too large." });
    expect(cancelled).toBe(true);
  });

  it("gives up at the timeout", async () => {
    const timer = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
    stubFetch(
      (_url, init) => new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const pending = fetchClientMetadataDocument(ID);
    timer.abort();
    expect(await pending).toEqual({ ok: false, description: "The client metadata document took too long." });
    expect(timeout).toHaveBeenCalledWith(4000);
  });
});
