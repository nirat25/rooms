import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, commands, type Author, type Store } from "@rooms/core";
import { seed } from "@rooms/core/testing/fixtures";

const deferred: Array<() => Promise<void>> = [];
vi.mock("next/server", () => ({ after: (fn: () => Promise<void>) => void deferred.push(fn) }));
let current: Store;
vi.mock("@/server/store", () => ({ getStore: async () => current }));

import { GET } from "@/app/api/cron/daily/route";
import { listWebhookRooms, postToWebhook, setRoomWebhook, validateWebhookUrl, withNotifications } from "./notify";

const HOOK = "https://hooks.slack.com/services/T000/B000/topsecret";
const flush = async () => {
  for (const fn of deferred.splice(0)) await fn();
};
let fetchMock: ReturnType<typeof vi.fn>;
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string));

beforeEach(() => {
  deferred.length = 0;
  fetchMock = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXTAUTH_URL", "https://rooms.example");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("validateWebhookUrl", () => {
  it("accepts the four chat services", () => {
    for (const url of [
      HOOK,
      "https://discord.com/api/webhooks/1/abc",
      "https://discordapp.com/api/webhooks/1/abc",
      "https://acme.webhook.office.com/webhookb2/x",
      "https://chat.googleapis.com/v1/spaces/A/messages?key=k&token=t",
      "https://hooks.slack.com:443/services/x",
    ])
      expect(validateWebhookUrl(url), url).toBeTruthy();
  });
  it("rejects everything else", () => {
    for (const url of [
      "",
      "not a url",
      "http://hooks.slack.com/services/x",
      "https://user:pw@hooks.slack.com/services/x",
      "https://hooks.slack.com:8443/services/x",
      "https://hooks.slack.com.evil.test/x",
      "https://evilwebhook.office.com/x",
      "https://discord.com/channels/1",
      "https://discord.com/api/webhooks/../../x",
      "https://127.0.0.1/x",
      "https://chat.example.com/x",
    ])
      expect(validateWebhookUrl(url), url).toBeNull();
  });
  it("takes extra exact hosts from the environment", () => {
    vi.stubEnv("ROOMS_WEBHOOK_HOSTS", "chat.example.com, other.test");
    expect(validateWebhookUrl("https://chat.example.com/x")).toBeTruthy();
    expect(validateWebhookUrl("https://a.chat.example.com/x")).toBeNull();
  });
});

describe("postToWebhook", () => {
  it("shapes the body, and logs the host but never the address", async () => {
    await postToWebhook("https://discord.com/api/webhooks/1/abc", "hi");
    expect(sent()).toEqual([{ content: "hi", allowed_mentions: { parse: [] } }]);
    expect(fetchMock.mock.calls[0][1].redirect).toBe("manual");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(new Response("no", { status: 404 }));
    expect(await postToWebhook(HOOK, "hi")).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error(`boom ${HOOK}`));
    expect(await postToWebhook(HOOK, "hi")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("topsecret");
  });
});

async function room() {
  const store = new MemoryStore();
  const fx = await seed(store);
  current = withNotifications(store);
  return { store: current, roomId: fx.launch.id, author: fx.samAuthor };
}

async function decision(store: Store, roomId: string, author: Author) {
  const posted = await commands.postItem({ store }, roomId, author, {
    kind: "decision",
    title: "Database <!channel>",
    options: [{ id: "pg", title: "Postgres", summary: "Managed Postgres" }],
  });
  if (!posted.ok) throw new Error(JSON.stringify(posted));
  return posted.value.item.id;
}

describe("withNotifications", () => {
  it("posts after a decision is decided or reopened, and for nothing else", async () => {
    const { store, roomId, author } = await room();
    await setRoomWebhook(store, roomId, HOOK);
    const id = await decision(store, roomId, author);
    expect(deferred).toHaveLength(0);
    expect((await commands.decide({ store }, id, author, "pg")).ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    await flush();
    expect((await commands.reopenDecision({ store }, id, author)).ok).toBe(true);
    await flush();
    const [decided, reopened] = sent().map((b) => b.text as string);
    expect(decided).toMatch(/^D-\d+ decided: "Database ‹!channel›" → Postgres\. By .+ in .+\. https:\/\/rooms\.example\/t\/.+\/r\/.+$/);
    expect(reopened).toMatch(/^D-\d+ reopened: "Database ‹!channel›"\. By /);
  });
  it("leaves the commit result alone when posting fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { store, roomId, author } = await room();
    await setRoomWebhook(store, roomId, HOOK);
    fetchMock.mockRejectedValue(new Error("down"));
    const r = await commands.decide({ store }, await decision(store, roomId, author), author, "pg");
    await flush();
    expect(r.ok).toBe(true);
  });
});

describe("daily note route", () => {
  const call = (auth?: string) =>
    GET(new Request("https://rooms.example/api/cron/daily", { headers: auth ? { authorization: auth } : {} }));

  it("needs the secret", async () => {
    await room();
    expect((await call("Bearer x")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  it("posts one short note per changed room and skips quiet or cleared rooms", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const { store, roomId, author } = await room();
    await setRoomWebhook(store, roomId, HOOK);
    expect(await (await call("Bearer s3cret")).json()).toEqual({ rooms: 1, posted: 0 });

    await commands.decide({ store }, await decision(store, roomId, author), author, "pg");
    await decision(store, roomId, author);
    for (let i = 0; i < 5; i++) await commands.postItem({ store }, roomId, author, { kind: "task", title: `Task ${i}` });
    deferred.length = 0;
    expect(await (await call("Bearer s3cret")).json()).toEqual({ rooms: 1, posted: 1 });
    const note = sent()[0].text as string;
    expect(note.split("\n").length).toBeLessThanOrEqual(8);
    expect(note).toContain("Decided (1): D-");
    expect(note).toContain("Still open (1):");
    expect(note).toContain("Tasks opened (5):");
    expect(note).toContain("+2 more");

    await setRoomWebhook(store, roomId, "");
    expect(await listWebhookRooms(store)).toEqual([]);
    expect(await (await call("Bearer s3cret")).json()).toEqual({ rooms: 0, posted: 0 });
  });
});
