import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it } from "vitest";
import { setup, type Harness } from "./helpers";

/** A real SDK client whose HTTP goes straight into the handler: no network. */
async function connect(h: Harness, token: string | null) {
  const calls: Array<{ method: string; status: number }> = [];
  const transport = new StreamableHTTPClientTransport(new URL("http://rooms.test/api/mcp"), {
    requestInit: token ? { headers: { Authorization: `Bearer ${token}` } } : {},
    fetch: async (input, init) => {
      const res = await h.handler(new Request(input as string | URL, init));
      calls.push({ method: init?.method ?? "GET", status: res.status });
      return res;
    },
  });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(transport);
  return { client, calls, close: () => client.close() };
}

describe("real SDK client against the handler", () => {
  it("initializes, lists tools, and calls tools end to end with typed output", async () => {
    const h = await setup();
    const { client, calls, close } = await connect(h, h.tokens.samAgent);
    try {
      expect(client.getServerVersion()?.name).toBe("rooms");
      const instructions = client.getInstructions() ?? "";
      expect(instructions).toMatch(/room_brief/);
      expect(instructions).toMatch(/room_inbox/);
      expect(instructions).toMatch(/room_task/);
      expect(instructions).toMatch(/room_challenge/);
      expect(instructions).toMatch(/quoted data/);

      const { prompts } = await client.listPrompts();
      expect(prompts.map((p) => p.name)).toContain("rooms_workflow");
      const prompt = await client.getPrompt({ name: "rooms_workflow", arguments: { room: "launch" } });
      expect((prompt.messages[0]?.content as { text?: string })?.text).toMatch(/launch/);
      expect((prompt.messages[0]?.content as { text?: string })?.text).toMatch(/room_brief/);

      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toContain("room_post");
      expect(tools).toHaveLength(11);

      const rooms = await client.callTool({ name: "room_list", arguments: {} });
      expect((rooms.structuredContent as any).rooms.map((r: any) => r.slug)).toEqual(["launch", "site"]);

      // The client validates structuredContent against each tool's outputSchema; a mismatch would throw here.
      const post = await client.callTool({ name: "room_post", arguments: { room: "launch", kind: "task", title: "From a real client" } });
      expect(post.isError).toBeFalsy();
      expect((post.structuredContent as any).item.ref).toBe("T-1");

      const claim = await client.callTool({ name: "room_task", arguments: { room: "launch", task: "T-1", action: "claim" } });
      expect((claim.structuredContent as any).item.status).toBe("claimed");

      const decision = await client.callTool({
        name: "room_post",
        arguments: { room: "launch", kind: "decision", title: "Ship", options: [{ title: "Now", summary: "Today" }, { title: "Later", summary: "Next week" }] },
      });
      expect(decision.isError).toBeFalsy();
      await client.callTool({ name: "room_decide", arguments: { room: "launch", decision: "D-1", action: "choose", option: "o1" } });
      await client.callTool({ name: "room_message", arguments: { room: "launch", body: "Hi", to: "dev@acme.test", on: "D-1" } });
      await client.callTool({ name: "room_challenge", arguments: { room: "launch", target: "D-1", body: "Too soon." } });
      await client.callTool({ name: "room_reopen", arguments: { room: "launch", decision: "D-1", reason: "New facts." } });
      const show = await client.callTool({ name: "room_show", arguments: { room: "launch", item: "D-1" } });
      expect(show.isError).toBeFalsy();
      const brief = await client.callTool({ name: "room_brief", arguments: { room: "launch" } });
      expect((brief.content as any)[0].text).toMatch(/Room brief/);
      const inbox = await client.callTool({ name: "room_inbox", arguments: { room: "launch" } });
      expect((inbox.structuredContent as any).count).toBe(0);

      const failed = await client.callTool({ name: "room_task", arguments: { room: "launch", task: "T-77", action: "claim" } });
      expect(failed.isError).toBe(true);
      expect((failed.content as any)[0].text).toMatch(/^not_found:/);
      expect((failed._meta as any).error.code).toBe("not_found");

      // The client probes for an SSE stream with GET; the stateless server answers 405 and the client carries on.
      expect(calls.every((c) => c.method !== "POST" || c.status < 400)).toBe(true);
    } finally {
      await close();
    }
  });

  it("a second client with another token sees the first client's writes", async () => {
    const h = await setup();
    const a = await connect(h, h.tokens.samAgent);
    const b = await connect(h, h.tokens.devAgent);
    try {
      await a.client.callTool({ name: "room_post", arguments: { room: "launch", kind: "task", title: "Shared" } });
      const brief = await b.client.callTool({ name: "room_brief", arguments: { room: "launch" } });
      expect((brief.content as any)[0].text).toMatch(/Shared/);
      const lost = await Promise.all([
        a.client.callTool({ name: "room_task", arguments: { room: "launch", task: "T-1", action: "claim" } }),
        b.client.callTool({ name: "room_task", arguments: { room: "launch", task: "T-1", action: "claim" } }),
      ]);
      expect(lost.filter((r) => r.isError)).toHaveLength(1);
    } finally {
      await a.close();
      await b.close();
    }
  });

  it("a client without a valid token cannot connect", async () => {
    const h = await setup();
    await expect(connect(h, "rooms_agent_bad")).rejects.toThrow();
    await expect(connect(h, null)).rejects.toThrow();
  });
});
