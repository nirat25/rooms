import { exchangeAuthCode, issueAuthCode, pkceChallenge, registerClient, refreshTokens, LAST_USED_INTERVAL_MS, ACCESS_TOKEN_TTL_MS } from "@rooms/core";
import { describe, expect, it } from "vitest";
import { createMcpHandler } from "../src";
import { call, mcpRequest, rpc, setup, textOf, type Harness } from "./helpers";

const RESOURCE = "http://rooms.test/api/mcp";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(64);
const T0 = "2026-12-08T10:00:00.000Z";

/** Sign a person in through core (what the web endpoints do) and return the tokens. */
async function oauthTokens(h: Harness, personId = h.sam.id, teamId = h.team.id, resource = RESOURCE) {
  const reg = await registerClient(h.store, { client_name: "Claude", redirect_uris: [REDIRECT] }, T0);
  if (!reg.ok) throw new Error(reg.description);
  const code = await issueAuthCode(h.store, { clientId: reg.value.id, redirectUri: REDIRECT, codeChallenge: await pkceChallenge(VERIFIER), resource, personId, teamId }, T0);
  if (!code.ok) throw new Error(code.description);
  const t = await exchangeAuthCode(h.store, { code: code.value, clientId: reg.value.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, T0);
  if (!t.ok) throw new Error(t.description);
  return { ...t.value, clientId: reg.value.id };
}

describe("401 challenge", () => {
  it("points at the protected resource metadata and names the scope", async () => {
    const h = await setup();
    const r = await h.handler(mcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" }, null));
    expect(r.status).toBe(401);
    const hdr = r.headers.get("www-authenticate")!;
    expect(hdr).toContain('resource_metadata="http://rooms.test/.well-known/oauth-protected-resource"');
    expect(hdr).toContain('scope="rooms"');
    expect(hdr).not.toContain("invalid_token"); // no token sent: no error field (RFC 6750)
  });

  it("uses the configured public origin, not the request Host", async () => {
    const h = await setup({ baseUrl: "https://rooms.example.com" });
    const r = await h.handler(mcpRequest({}, null));
    expect(r.headers.get("www-authenticate")).toContain('resource_metadata="https://rooms.example.com/.well-known/oauth-protected-resource"');
  });

  it("adds error=invalid_token for a bad token", async () => {
    const h = await setup();
    const r = await rpc(h, "rooms_oat_made-up", "tools/list");
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });
});

describe("OAuth access tokens on the MCP endpoint", () => {
  it("work for tools, signed with the person and the app", async () => {
    const h = await setup();
    const t = await oauthTokens(h);
    expect((await rpc(h, t.access_token, "tools/list")).body.result.tools.length).toBeGreaterThan(5);
    const posted = await call(h, t.access_token, "room_post", { room: "launch", kind: "task", title: "Posted by OAuth" });
    expect(posted.isError).toBeFalsy();
    const items = await h.store.listItems("room_launch");
    const item = items.find((i) => i.kind === "task" && i.title === "Posted by OAuth")!;
    const agent = (await h.store.listAgents({ personId: h.sam.id })).find((a) => a.source === "oauth")!;
    expect(item.author).toEqual({ personId: h.sam.id, agentId: agent.id });
    expect(agent).toMatchObject({ clientName: "Claude", vendor: "claude", teamId: h.team.id });
  });

  it("static agent tokens keep working", async () => {
    const h = await setup();
    expect((await call(h, h.tokens.samAgent, "room_list")).isError).toBeFalsy();
  });

  it("a token issued for another resource is refused", async () => {
    const h = await setup();
    const t = await oauthTokens(h, h.sam.id, h.team.id, "https://other.example/api/mcp");
    expect((await rpc(h, t.access_token, "tools/list")).status).toBe(401);
  });

  it("an expired token is refused", async () => {
    const h = await setup();
    const t = await oauthTokens(h);
    const later = createMcpHandler({ store: h.store, now: () => new Date(Date.parse(T0) + ACCESS_TOKEN_TTL_MS + 1).toISOString() });
    const r = await later(mcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" }, t.access_token));
    expect(r.status).toBe(401);
  });

  it("a refresh token is refused as a bearer", async () => {
    const h = await setup();
    const t = await oauthTokens(h);
    expect((await rpc(h, t.refresh_token, "tools/list")).status).toBe(401);
  });

  it("stops working when the agent is revoked", async () => {
    const h = await setup();
    const t = await oauthTokens(h);
    expect((await rpc(h, t.access_token, "tools/list")).status).toBe(200);
    const agent = (await h.store.listAgents({ personId: h.sam.id })).find((a) => a.source === "oauth")!;
    await h.store.putAgent({ ...agent, revokedAt: T0 });
    expect((await rpc(h, t.access_token, "tools/list")).status).toBe(401);
    expect(await refreshTokens(h.store, { refreshToken: t.refresh_token, clientId: t.clientId }, T0)).toMatchObject({ ok: false });
  });

  it("only sees rooms of the team and rooms the person belongs to", async () => {
    const h = await setup();
    const t = await oauthTokens(h, h.dev.id); // Dev is in "launch", not in "site"
    const list = await call(h, t.access_token, "room_list");
    expect(textOf(list)).toContain("launch");
    expect(textOf(list)).not.toContain("site");
    expect(textOf(list)).not.toContain("secret");
    const site = await call(h, t.access_token, "room_brief", { room: "site" });
    expect(site.isError).toBe(true);
    const other = await call(h, t.access_token, "room_brief", { room: "secret" });
    expect(other.isError).toBe(true);
  });

  it("cannot reach people-only rooms, same as any agent", async () => {
    const h = await setup();
    await h.store.putRoom({ id: "room_leads", teamId: h.team.id, name: "Hot Leads", slug: "leads", peopleOnly: true });
    await h.store.addRoomMember({ roomId: "room_leads", personId: h.sam.id });
    const t = await oauthTokens(h);
    expect(textOf(await call(h, t.access_token, "room_list"))).not.toContain("leads");
    for (const [name, args] of [
      ["room_brief", { room: "leads" }],
      ["room_post", { room: "leads", kind: "task", title: "Sneaky" }],
      ["room_message", { room: "leads", body: "Sneaky" }],
      ["room_inbox", { room: "leads" }],
    ] as const) {
      const r = await call(h, t.access_token, name, args);
      expect(r.isError, name).toBe(true);
      expect(r._meta.error.code).toBe("not_found");
    }
    expect((await h.store.listItems("room_leads")).length).toBe(0);
  });

  it("records lastUsedAt, at most once a minute", async () => {
    const h = await setup();
    const t = await oauthTokens(h);
    let clock = Date.parse(T0) + 1000;
    const handler = createMcpHandler({ store: h.store, now: () => new Date(clock).toISOString() });
    const ping = () => handler(mcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" }, t.access_token));
    const agent = async () => (await h.store.listAgents({ personId: h.sam.id })).find((a) => a.source === "oauth")!;
    expect(await ping()).toHaveProperty("status", 200);
    expect((await agent()).lastUsedAt).toBe(new Date(clock).toISOString());
    const first = (await agent()).lastUsedAt;
    clock += 10_000;
    await ping();
    expect((await agent()).lastUsedAt).toBe(first);
    clock += LAST_USED_INTERVAL_MS;
    await ping();
    expect((await agent()).lastUsedAt).toBe(new Date(clock).toISOString());
  });

  it("also records lastUsedAt for static tokens", async () => {
    const h = await setup();
    await rpc(h, h.tokens.samAgent, "tools/list");
    expect((await h.store.getAgent(h.samAgent.id))?.lastUsedAt).toBeTruthy();
  });
});
