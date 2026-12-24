import { revokeAgent } from "@rooms/core";
import { describe, expect, it } from "vitest";
import { TOOLS } from "../src";
import { mcpRequest, rpc, setup } from "./helpers";

const EXPECTED = ["room_list", "room_brief", "room_post", "room_message", "room_inbox", "room_task", "room_link", "room_challenge", "room_ask", "room_decide", "room_reopen", "room_show"];

describe("handler: auth", () => {
  it("401 without a token, with WWW-Authenticate and a readable JSON error", async () => {
    const h = await setup();
    const res = await h.handler(mcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" }, null));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/^Bearer/);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
    expect(body.error.message).toMatch(/Authorization: Bearer/);
  });

  it("401 for an unknown token and for a malformed header", async () => {
    const h = await setup();
    const unknown = await rpc(h, "rooms_agent_nope", "tools/list");
    expect(unknown.status).toBe(401);
    expect(unknown.headers.get("www-authenticate")).toMatch(/^Bearer/);
    const res = await h.handler(mcpRequest({}, null, { authorization: "Basic abc" }));
    expect(res.status).toBe(401);
  });

  it("401 for a revoked token", async () => {
    const h = await setup();
    expect((await rpc(h, h.tokens.devAgent, "tools/list")).status).toBe(200);
    await h.store.putAgent(revokeAgent(h.devAgent, h.now()));
    const r = await rpc(h, h.tokens.devAgent, "tools/list");
    expect(r.status).toBe(401);
    expect(r.body.error.message).toMatch(/revoked/);
  });

  it("a token revoked between two calls stops working at once", async () => {
    const h = await setup();
    await rpc(h, h.tokens.samAgent, "tools/call", { name: "room_list", arguments: {} });
    await h.store.putAgent(revokeAgent(h.samAgent, h.now()));
    expect((await rpc(h, h.tokens.samAgent, "tools/call", { name: "room_list", arguments: {} })).status).toBe(401);
  });

  it("rejects GET and DELETE with 405 (stateless, no SSE)", async () => {
    const h = await setup();
    for (const m of ["GET", "DELETE"]) {
      const res = await h.handler(mcpRequest(null, h.tokens.samAgent, {}, m));
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
  });
});

describe("handler: protocol", () => {
  it("answers initialize with tools capability, instructions and no session id", async () => {
    const h = await setup();
    const r = await rpc(h, h.tokens.samAgent, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/application\/json/);
    expect(r.headers.get("mcp-session-id")).toBeNull();
    expect(r.body.result.serverInfo.name).toBe("rooms");
    expect(r.body.result.capabilities.tools).toBeDefined();
    expect(r.body.result.instructions).toMatch(/quoted data/);
  });

  it("leaves room_ask out when no answer function is wired", async () => {
    const h = await setup();
    const r = await rpc(h, h.tokens.samAgent, "tools/list");
    const names = (r.body.result.tools as Array<{ name: string }>).map((t) => t.name);
    expect(names.sort()).toEqual(EXPECTED.filter((n) => n !== "room_ask").sort());
    const init = await rpc(h, h.tokens.samAgent, "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    const prompt = await rpc(h, h.tokens.samAgent, "prompts/get", { name: "rooms_workflow" });
    expect(prompt.body.result).toBeDefined();
    expect(JSON.stringify([init.body.result, prompt.body.result])).not.toContain("room_ask");
  });

  it("lists all tools with descriptions, input and output schemas", async () => {
    const h = await setup({ ask: async () => ({ answer: "x", cited: [] }) });
    const r = await rpc(h, h.tokens.samAgent, "tools/list");
    const tools = r.body.result.tools as Array<any>;
    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
    expect(TOOLS.map((t) => t.name).sort()).toEqual([...EXPECTED].sort());
    for (const t of tools) {
      expect(t.description.length).toBeGreaterThan(60);
      expect(t.description).toMatch(/Example/);
      expect(t.inputSchema.type).toBe("object");
      expect(t.outputSchema.type).toBe("object");
      expect(typeof t.annotations.readOnlyHint).toBe("boolean");
    }
    const post = tools.find((t) => t.name === "room_post");
    expect(post.inputSchema.required).toEqual(expect.arrayContaining(["room", "kind"]));
    expect(post.inputSchema.properties.room.description).toMatch(/slug/);
  });

  it("each request is independent: two servers handle two requests without sessions", async () => {
    const h = await setup();
    const [a, b] = await Promise.all([rpc(h, h.tokens.samAgent, "tools/list"), rpc(h, h.tokens.devAgent, "tools/list")]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
  });

  it("unknown tool and bad JSON give errors, not crashes", async () => {
    const h = await setup();
    const r = await rpc(h, h.tokens.samAgent, "tools/call", { name: "room_nope", arguments: {} });
    expect(r.body.result.isError).toBe(true);
    expect(r.body.result.content[0].text).toMatch(/^not_found: No tool named "room_nope"/);
    const res = await h.handler(new Request("http://rooms.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${h.tokens.samAgent}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "{not json" }));
    expect(res.status).toBe(400);
  });
});
