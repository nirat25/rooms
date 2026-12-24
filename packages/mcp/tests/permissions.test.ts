import { MemoryStore, createAgent } from "@rooms/core";
import type { Link, Store } from "@rooms/core";
import { describe, expect, it } from "vitest";
import { call, setup, textOf, type Harness } from "./helpers";

/** Valid arguments for every room tool, aimed at `room`. */
const argsFor = (room: string): Array<[string, Record<string, unknown>]> => [
  ["room_brief", { room }],
  ["room_post", { room, kind: "task", title: "x" }],
  ["room_message", { room, body: "x" }],
  ["room_inbox", { room }],
  ["room_task", { room, task: "T-1", action: "claim" }],
  ["room_link", { room, from: "T-1", kind: "about", to: "T-2" }],
  ["room_challenge", { room, target: "T-1", body: "x" }],
  ["room_ask", { room, question: "x" }],
  ["room_decide", { room, decision: "D-1", action: "agree" }],
  ["room_reopen", { room, decision: "D-1", reason: "x" }],
  ["room_show", { room, item: "T-1" }],
];

async function anaAgent(h: Harness) {
  const { agent, token } = await createAgent({ personId: h.ana.id, teamId: h.team.id, vendor: "gemini", machine: "ana-pc", label: "Ana's Gemini" }, { id: "agt_ana" });
  await h.store.putAgent(agent);
  return token;
}

describe("permissions", () => {
  it("a person who is not in a room cannot read or write it through any tool", async () => {
    const h = await setup({ ask: async () => ({ answer: "x", cited: [] }) });
    await call(h, h.tokens.samAgent, "room_post", { room: "site", kind: "task", title: "Site task" });
    for (const [tool, args] of argsFor("site")) {
      const r = await call(h, h.tokens.devAgent, tool, args);
      expect(r.isError, tool).toBe(true);
      expect(r._meta.error.code, tool).toBe("forbidden");
      expect(textOf(r), tool).toMatch(/^forbidden: You are not a member of room "Site"/);
    }
    expect((await h.store.listItems("room_site")).map((i) => i.kind)).toEqual(["task"]);
  });

  it("a team member outside a room is blocked, while the same person can use their own rooms", async () => {
    const h = await setup();
    const token = await anaAgent(h);
    expect(textOf(await call(h, token, "room_brief", { room: "launch" }))).toMatch(/^forbidden:/);
    expect((await call(h, token, "room_brief", { room: "site" })).isError).toBeFalsy();
    expect((await call(h, token, "room_list")).structuredContent.rooms.map((r: any) => r.slug)).toEqual(["site"]);
  });

  it("a token for team A never sees team B", async () => {
    const h = await setup({ ask: async () => ({ answer: "x", cited: [] }) });
    await h.store.putRoom({ id: "room_other_launch", teamId: h.otherTeam.id, name: "Their launch", slug: "launch" });
    await h.store.addRoomMember({ roomId: "room_other_launch", personId: h.eve.id });
    await call(h, h.tokens.eveAgent, "room_post", { room: "launch", kind: "task", title: "Eve's secret task" });

    // Sam asks for team B's room by slug and gets nothing.
    for (const [tool, args] of argsFor("secret")) {
      const r = await call(h, h.tokens.samAgent, tool, args);
      expect(r.isError, tool).toBe(true);
      expect(r._meta.error.code, tool).toBe("not_found");
    }
    // The same slug in team B is a different room; Sam's "launch" is his own.
    const brief = await call(h, h.tokens.samAgent, "room_brief", { room: "launch" });
    expect(textOf(brief)).not.toMatch(/Eve's secret task/);
    expect((await call(h, h.tokens.eveAgent, "room_brief", { room: "launch" })).isError).toBeFalsy();
    // Eve cannot reach team A.
    expect(textOf(await call(h, h.tokens.eveAgent, "room_brief", { room: "site" }))).toMatch(/^not_found/);
    expect((await call(h, h.tokens.eveAgent, "room_list")).structuredContent.rooms.map((r: any) => r.slug).sort()).toEqual(["launch", "secret"]);
  });

  it("an item id from another room is not found, for show, link, post links, and message threads", async () => {
    const h = await setup();
    const site = await call(h, h.tokens.samAgent, "room_post", { room: "site", kind: "task", title: "Site only" });
    const siteId = site.structuredContent.item.id as string;
    await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "Launch task" });
    const secretTask = await h.ctx.store.listItems("room_launch");
    const launchId = secretTask[0]!.id;

    for (const r of [
      await call(h, h.tokens.samAgent, "room_show", { room: "launch", item: siteId }),
      await call(h, h.tokens.samAgent, "room_link", { room: "launch", from: "T-1", kind: "about", to: siteId }),
      await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "y", links: [{ kind: "about", to: siteId }] }),
      await call(h, h.tokens.samAgent, "room_message", { room: "launch", body: "z", on: siteId }),
      await call(h, h.tokens.samAgent, "room_challenge", { room: "launch", target: siteId, body: "z" }),
      await call(h, h.tokens.samAgent, "room_task", { room: "launch", task: siteId, action: "claim" }),
    ]) {
      expect(r.isError).toBe(true);
      expect(r._meta.error.code).toBe("not_found");
      expect(textOf(r)).not.toMatch(/Site only/);
    }
    // And the reverse direction.
    expect((await call(h, h.tokens.eveAgent, "room_show", { room: "secret", item: launchId })).isError).toBe(true);
    expect(await h.store.listLinks("room_launch")).toEqual([]);
  });

  it("room_show drops a link that points into another room", async () => {
    const real = new MemoryStore();
    // A store that wrongly returns a cross-room link, to prove the tool re-checks.
    let rogue: Link | null = null;
    const store = new Proxy(real, {
      get(target, prop, recv) {
        if (prop === "listLinks") return async (roomId: string) => [...(await target.listLinks(roomId)), ...(rogue && roomId === rogue.roomId ? [rogue] : [])];
        if (prop === "linksFor") return async (id: string) => [...(await target.linksFor(id)), ...(rogue && (rogue.fromId === id || rogue.toId === id) ? [rogue] : [])];
        const v = Reflect.get(target, prop, recv);
        return typeof v === "function" ? v.bind(target) : v;
      },
    }) as Store;
    const h = await setup({ store });
    const a = await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "Launch task" });
    const b = await call(h, h.tokens.samAgent, "room_post", { room: "site", kind: "evidence", subtype: "claim", body: "SITE-SECRET-BODY" });
    rogue = {
      id: "lnk_rogue",
      roomId: "room_launch",
      fromId: a.structuredContent.item.id,
      toId: b.structuredContent.item.id,
      kind: "blocks",
      author: h.samAuthor,
      createdAt: h.now(),
    };
    const r = await call(h, h.tokens.samAgent, "room_show", { room: "launch", item: "T-1" });
    expect(r.isError, textOf(r)).toBeFalsy();
    expect(textOf(r)).not.toMatch(/SITE-SECRET-BODY/);
    expect(JSON.stringify(r.structuredContent)).not.toMatch(/SITE-SECRET-BODY|lnk_rogue/);
    expect(r.structuredContent.links).toEqual([]);
    expect(r.structuredContent.impact).toEqual([]);
    const brief = await call(h, h.tokens.samAgent, "room_brief", { room: "launch", focus: "T-1" });
    expect(textOf(brief)).not.toMatch(/SITE-SECRET-BODY/);
  });

  it("access is re-checked on every call: removing a room member cuts them off at once", async () => {
    const h = await setup();
    expect((await call(h, h.tokens.devAgent, "room_brief", { room: "launch" })).isError).toBeFalsy();
    await h.store.removeRoomMember("room_launch", h.dev.id);
    const r = await call(h, h.tokens.devAgent, "room_brief", { room: "launch" });
    expect(textOf(r)).toMatch(/^forbidden:/);
    expect((await call(h, h.tokens.devAgent, "room_list")).structuredContent.rooms).toEqual([]);
  });

  it("an archived room can be read but not written", async () => {
    const h = await setup();
    await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "Old" });
    await h.store.putRoom({ ...h.launch, archivedAt: h.now() });
    expect((await call(h, h.tokens.samAgent, "room_brief", { room: "launch" })).isError).toBeFalsy();
    const w = await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "New" });
    expect(textOf(w)).toMatch(/^forbidden: Room "Launch" is archived and read-only/);
    expect(textOf(await call(h, h.tokens.samAgent, "room_task", { room: "launch", task: "T-1", action: "claim" }))).toMatch(/^forbidden:/);
  });

  it("writes are signed with the person and the agent", async () => {
    const h = await setup();
    const r = await call(h, h.tokens.devAgent, "room_post", { room: "launch", kind: "task", title: "Signed" });
    const item = await h.store.getItem(r.structuredContent.item.id);
    expect(item!.author).toEqual({ personId: "p_dev", agentId: "agt_dev" });
    expect(r.structuredContent.item.by).toBe("Dev via chatgpt (dev-laptop)");
  });
});
