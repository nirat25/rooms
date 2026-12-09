import { commands, createAgent, setPeopleOnly } from "@rooms/core";
import type { ZodObject } from "zod";
import { describe, expect, it } from "vitest";
import { TOOLS } from "../src";
import { call, rpc, setup, textOf, type Harness } from "./helpers";

/** Valid arguments for every tool that takes a room. A new tool fails the coverage test until it is added here. */
const ROOM_TOOL_ARGS = (room: string): Record<string, Record<string, unknown>> => ({
  room_brief: { room },
  room_post: { room, kind: "task", title: "Sneaky task" },
  room_message: { room, body: "Sneaky message" },
  room_inbox: { room },
  room_task: { room, task: "T-1", action: "claim" },
  room_link: { room, from: "T-1", kind: "about", to: "T-2" },
  room_challenge: { room, target: "T-1", body: "Sneaky challenge" },
  room_ask: { room, question: "What is in here?" },
  room_decide: { room, decision: "D-1", action: "agree" },
  room_reopen: { room, decision: "D-1", reason: "Sneaky reopen" },
  room_show: { room, item: "T-1" },
});
/** Tools that do not take a room; each has its own check below. */
const NO_ROOM_TOOLS = ["room_list"];

const hasRoomArg = (name: string) => "room" in (TOOLS.find((t) => t.name === name)!.input as ZodObject).shape;

async function withLeads() {
  const h = await setup({ ask: async () => ({ answer: "LEADS-SECRET-ANSWER", cited: [] }) });
  await h.store.putRoom({ id: "room_leads", teamId: h.team.id, name: "Hot Leads Q1", slug: "leads", peopleOnly: true });
  await h.store.addRoomMember({ roomId: "room_leads", personId: h.sam.id });
  await h.store.addRoomMember({ roomId: "room_leads", personId: h.dev.id });
  const mk = (title: string) => commands.postItem(h.ctx, "room_leads", { personId: h.sam.id, agentId: null }, { kind: "task", title });
  await mk("LEADS-SECRET-TASK");
  await mk("LEADS-SECRET-TASK-2");
  await commands.postItem(h.ctx, "room_leads", { personId: h.sam.id, agentId: null }, {
    kind: "decision",
    title: "LEADS-SECRET-DECISION",
    options: [{ title: "A", summary: "a" }, { title: "B", summary: "b" }],
  });
  return h;
}

const noLeak = (h: Harness, ...texts: string[]) => {
  for (const t of texts) expect(t).not.toMatch(/LEADS-SECRET|Hot Leads|room_leads|leads/i);
};

describe("people-only rooms", () => {
  it("every room tool is covered by this test, so a new tool cannot skip the rule", () => {
    const names = TOOLS.map((t) => t.name as string);
    const covered = Object.keys(ROOM_TOOL_ARGS("x"));
    for (const n of names) {
      if (NO_ROOM_TOOLS.includes(n)) expect(hasRoomArg(n), `${n} takes a room, remove it from NO_ROOM_TOOLS`).toBe(false);
      else expect(covered, `Tool ${n} has no people-only test: add it to ROOM_TOOL_ARGS`).toContain(n);
    }
    for (const n of covered) expect(names, `ROOM_TOOL_ARGS lists unknown tool ${n}`).toContain(n);
  });

  it("every tool answers not_found for an agent token, the same as for a room that does not exist", async () => {
    const h = await withLeads();
    const before = await h.store.listItems("room_leads");
    const events = (await h.store.timeline({ roomId: "room_leads", limit: 100 })).length;
    for (const agentToken of [h.tokens.samAgent, h.tokens.devAgent]) {
      for (const [tool, args] of Object.entries(ROOM_TOOL_ARGS("leads"))) {
        const hidden = await call(h, agentToken, tool, args);
        const missing = await call(h, agentToken, tool, ROOM_TOOL_ARGS("nothing-here")[tool]!);
        expect(hidden.isError, tool).toBe(true);
        expect(hidden._meta.error.code, tool).toBe("not_found");
        // Same text as a missing room, except the slug the caller typed.
        expect(textOf(hidden).replace("leads", "X"), tool).toBe(textOf(missing).replace("nothing-here", "X"));
        noLeak(h, textOf(hidden).replace(/"leads"/g, ""), JSON.stringify(hidden.structuredContent ?? {}));
      }
    }
    // Nothing was written: not by posting, messaging, claiming, linking, challenging, deciding or reopening.
    expect(await h.store.listItems("room_leads")).toEqual(before);
    expect((await h.store.timeline({ roomId: "room_leads", limit: 100 })).length).toBe(events);
    expect(await h.store.listLinks("room_leads")).toEqual([]);
  });

  it("an item id of a people-only room is not found through another room", async () => {
    const h = await withLeads();
    const id = (await h.store.listItems("room_leads"))[0]!.id;
    for (const r of [
      await call(h, h.tokens.samAgent, "room_show", { room: "launch", item: id }),
      await call(h, h.tokens.samAgent, "room_post", { room: "launch", kind: "task", title: "y", links: [{ kind: "about", to: id }] }),
      await call(h, h.tokens.samAgent, "room_task", { room: "launch", task: id, action: "claim" }),
    ]) {
      expect(r.isError).toBe(true);
      expect(r._meta.error.code).toBe("not_found");
    }
    expect(await h.store.listLinks("room_launch")).toEqual([]);
  });

  it("room_list leaves the room out, and room_brief and room_list never mention it", async () => {
    const h = await withLeads();
    for (const t of [h.tokens.samAgent, h.tokens.devAgent]) {
      const list = await call(h, t, "room_list");
      expect(list.structuredContent.rooms.map((r: any) => r.slug)).not.toContain("leads");
      noLeak(h, textOf(list), JSON.stringify(list.structuredContent));
      expect(JSON.stringify(list.structuredContent)).not.toMatch(/"count"|total/i);
    }
    // Briefs of other rooms carry no trace of it, even with the person in both.
    const brief = await call(h, h.tokens.samAgent, "room_brief", { room: "launch" });
    expect(brief.isError).toBeFalsy();
    noLeak(h, textOf(brief), JSON.stringify(brief.structuredContent));
    // The same list with the flag removed shows the room again: the rule is the flag, not the data.
    await setPeopleOnly(h.store, "room_leads", false, h.now());
    expect((await call(h, h.tokens.samAgent, "room_list")).structuredContent.rooms.map((r: any) => r.slug)).toContain("leads");
    expect((await call(h, h.tokens.samAgent, "room_brief", { room: "leads" })).isError).toBeFalsy();
  });

  it("setting the flag on a room an agent already used cuts the agent off at once; the person keeps access", async () => {
    const h = await setup();
    expect((await call(h, h.tokens.samAgent, "room_brief", { room: "launch" })).isError).toBeFalsy();
    const flagged = await setPeopleOnly(h.store, "room_launch", true, h.now());
    expect(flagged.ok).toBe(true);
    const r = await call(h, h.tokens.samAgent, "room_brief", { room: "launch" });
    expect(r._meta.error.code).toBe("not_found");
    // The person's own access (web) is unchanged: core still authorizes the person.
    const { authorizeRoom } = await import("@rooms/core");
    expect((await authorizeRoom(h.store, { type: "person", personId: h.sam.id }, "room_launch", "write")).ok).toBe(true);
  });

  it("room_ask never reaches the answering function for a people-only room", async () => {
    let calls = 0;
    const h = await setup({ ask: async () => (calls++, { answer: "x", cited: [] }) });
    await setPeopleOnly(h.store, "room_launch", true, h.now());
    const r = await call(h, h.tokens.samAgent, "room_ask", { room: "launch", question: "What is here?" });
    expect(r._meta.error.code).toBe("not_found");
    expect(calls).toBe(0);
  });

  it("an agent of a person who is not in the room gets not_found, not a different error, so the room cannot be probed", async () => {
    const h = await withLeads();
    const { agent, token } = await createAgent({ personId: h.ana.id, teamId: h.team.id, vendor: "gemini", machine: "ana-pc", label: "Ana's Gemini" }, { id: "agt_ana" });
    await h.store.putAgent(agent);
    const r = await call(h, token, "room_brief", { room: "leads" });
    expect(r._meta.error.code).toBe("not_found");
    const unknown = await rpc(h, token, "tools/call", { name: "room_brief", arguments: { room: "zzz" } });
    expect(unknown.body.result._meta.error.code).toBe("not_found");
  });
});
