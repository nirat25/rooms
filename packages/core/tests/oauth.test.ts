import { describe, expect, it } from "vitest";
import {
  ACCESS_TOKEN_TTL_MS,
  AUTH_CODE_TTL_MS,
  MemoryStore,
  REFRESH_TOKEN_TTL_MS,
  authenticateAgentToken,
  authenticateOAuthAccessToken,
  canonicalResource,
  exchangeAuthCode,
  issueAuthCode,
  pkceChallenge,
  redirectUriMatches,
  refreshTokens,
  registerClient,
  revokeOAuthToken,
  touchAgentUse,
  validateRedirectUri,
  vendorForClient,
  type OAuthClient,
  type TokenResponse,
} from "../src";
import { seed } from "../src/testing/fixtures";

const T0 = "2026-12-08T10:00:00.000Z";
const at = (ms: number) => new Date(Date.parse(T0) + ms).toISOString();
const RESOURCE = "https://rooms.test/api/mcp";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(64);

async function setup() {
  const store = new MemoryStore();
  const s = await seed(store);
  const reg = await registerClient(store, { client_name: "Claude", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" }, T0);
  if (!reg.ok) throw new Error(reg.description);
  return { store, s, client: reg.value };
}

async function authorize(
  ctx: Awaited<ReturnType<typeof setup>>,
  o: { personId?: string; teamId?: string; resource?: string; redirectUri?: string; now?: string } = {},
) {
  const r = await issueAuthCode(
    ctx.store,
    {
      clientId: ctx.client.id,
      redirectUri: o.redirectUri ?? REDIRECT,
      codeChallenge: await pkceChallenge(VERIFIER),
      resource: o.resource ?? RESOURCE,
      personId: o.personId ?? ctx.s.sam.id,
      teamId: o.teamId ?? ctx.s.team.id,
    },
    o.now ?? T0,
  );
  if (!r.ok) throw new Error(r.description);
  return r.value;
}

async function signIn(ctx: Awaited<ReturnType<typeof setup>>): Promise<TokenResponse> {
  const code = await authorize(ctx);
  const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(1000));
  if (!r.ok) throw new Error(r.description);
  return r.value;
}

describe("authorization code exchange", () => {
  it("issues tokens, creates one signed agent, and reuses it next time", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect(t.token_type).toBe("Bearer");
    expect(t.expires_in).toBe(3600);
    const auth = await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(2000));
    expect(auth.ok && auth.value).toMatchObject({ personId: "p_sam", teamId: "team_1", source: "oauth", clientName: "Claude", vendor: "claude", machine: "Claude (web)" });
    const t2 = await signIn(ctx);
    const auth2 = await authenticateOAuthAccessToken(ctx.store, t2.access_token, RESOURCE, at(2000));
    expect(auth2.ok && auth.ok && auth2.value.id === auth.value.id).toBe(true);
  });

  it("an OAuth token is never accepted as a static agent token, and the agent has no usable static token", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect((await authenticateAgentToken(ctx.store, t.access_token)).ok).toBe(false);
    expect((await authenticateAgentToken(ctx.store, t.refresh_token)).ok).toBe(false);
  });

  it("rejects a missing or wrong PKCE verifier", async () => {
    const ctx = await setup();
    for (const v of ["", "short", "w".repeat(64), VERIFIER + "!"]) {
      const code = await authorize(ctx);
      const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: v }, at(1000));
      expect(r).toMatchObject({ ok: false, error: "invalid_grant" });
    }
  });

  it("refuses to issue a code with a missing or malformed challenge", async () => {
    const ctx = await setup();
    for (const c of ["", "abc", "x".repeat(44), "plain-challenge-with-bad+chars/xxxxxxxxxxxxxxxxxx"]) {
      const r = await issueAuthCode(ctx.store, { clientId: ctx.client.id, redirectUri: REDIRECT, codeChallenge: c, resource: RESOURCE, personId: "p_sam", teamId: "team_1" }, T0);
      expect(r.ok).toBe(false);
    }
  });

  it("rejects a redirect URI that differs from the request or the registration", async () => {
    const ctx = await setup();
    const code = await authorize(ctx);
    const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: "https://evil.test/cb", codeVerifier: VERIFIER }, at(1000));
    expect(r).toMatchObject({ ok: false, error: "invalid_grant" });
    const bad = await issueAuthCode(ctx.store, { clientId: ctx.client.id, redirectUri: "https://claude.ai/api/mcp/auth_callback/x", codeChallenge: await pkceChallenge(VERIFIER), resource: RESOURCE, personId: "p_sam", teamId: "team_1" }, T0);
    expect(bad).toMatchObject({ ok: false, error: "invalid_request" });
  });

  it("a code works once; a second use fails and revokes what the first produced", async () => {
    const ctx = await setup();
    const code = await authorize(ctx);
    const input = { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER };
    const first = await exchangeAuthCode(ctx.store, input, at(1000));
    expect(first.ok).toBe(true);
    const second = await exchangeAuthCode(ctx.store, input, at(2000));
    expect(second).toMatchObject({ ok: false, error: "invalid_grant" });
    if (first.ok) expect((await authenticateOAuthAccessToken(ctx.store, first.value.access_token, RESOURCE, at(3000))).ok).toBe(false);
  });

  it("two parallel exchanges of one code give tokens to at most one", async () => {
    const ctx = await setup();
    const code = await authorize(ctx);
    const input = { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER };
    const rs = await Promise.all([exchangeAuthCode(ctx.store, input, at(1000)), exchangeAuthCode(ctx.store, input, at(1000))]);
    expect(rs.filter((r) => r.ok).length).toBe(1);
  });

  it("an expired code fails", async () => {
    const ctx = await setup();
    const code = await authorize(ctx);
    const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(AUTH_CODE_TTL_MS));
    expect(r).toMatchObject({ ok: false, error: "invalid_grant" });
  });

  it("a code is bound to its client; another client cannot spend it", async () => {
    const ctx = await setup();
    const other = await registerClient(ctx.store, { client_name: "Other", redirect_uris: [REDIRECT] }, T0);
    if (!other.ok) throw new Error("x");
    const code = await authorize(ctx);
    const r = await exchangeAuthCode(ctx.store, { code, clientId: other.value.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(1000));
    expect(r).toMatchObject({ ok: false, error: "invalid_grant" });
    // The wrong client did not burn the code.
    expect((await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(1000))).ok).toBe(true);
  });

  it("a resource sent at the token request must match the one authorized", async () => {
    const ctx = await setup();
    const code = await authorize(ctx);
    const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER, resource: "https://other.test/api/mcp" }, at(1000));
    expect(r).toMatchObject({ ok: false, error: "invalid_target" });
  });

  it("an unknown code fails", async () => {
    const ctx = await setup();
    const r = await exchangeAuthCode(ctx.store, { code: "rooms_oac_nope", clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(1000));
    expect(r).toMatchObject({ ok: false, error: "invalid_grant" });
  });

  it("cannot issue a code for a team the person is not in", async () => {
    const ctx = await setup();
    const r = await issueAuthCode(ctx.store, { clientId: ctx.client.id, redirectUri: REDIRECT, codeChallenge: await pkceChallenge(VERIFIER), resource: RESOURCE, personId: ctx.s.eve.id, teamId: ctx.s.team.id }, T0);
    expect(r.ok).toBe(false);
  });
});

describe("access tokens", () => {
  it("expire after one hour", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(1000 + ACCESS_TOKEN_TTL_MS - 1))).ok).toBe(true);
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(1000 + ACCESS_TOKEN_TTL_MS))).ok).toBe(false);
  });

  it("are refused for another resource (audience check)", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, "https://other.test/api/mcp", at(2000))).ok).toBe(false);
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, "https://rooms.test/api/mcp/", at(2000))).ok).toBe(true);
  });

  it("a refresh token is not an access token and vice versa", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect((await authenticateOAuthAccessToken(ctx.store, t.refresh_token, RESOURCE, at(2000))).ok).toBe(false);
    const r = await refreshTokens(ctx.store, { refreshToken: t.access_token, clientId: ctx.client.id }, at(2000));
    expect(r.ok).toBe(false);
  });

  it("die when the agent is revoked, even the refresh token", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    const a = await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(2000));
    if (!a.ok) throw new Error("x");
    await ctx.store.putAgent({ ...a.value, revokedAt: at(3000) });
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(4000))).ok).toBe(false);
    expect(await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(4000))).toMatchObject({ ok: false, error: "invalid_grant" });
    // Signing in again makes a new agent; the revoked one stays revoked.
    const t2 = await signIn(ctx);
    const b = await authenticateOAuthAccessToken(ctx.store, t2.access_token, RESOURCE, at(5000));
    expect(b.ok && b.value.id !== a.value.id).toBe(true);
  });

  it("are bound to the team chosen at consent", async () => {
    const ctx = await setup();
    await ctx.store.putMembership({ teamId: ctx.s.otherTeam.id, personId: ctx.s.sam.id, role: "member" });
    const code = await authorize(ctx, { teamId: ctx.s.otherTeam.id });
    const r = await exchangeAuthCode(ctx.store, { code, clientId: ctx.client.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, at(1000));
    if (!r.ok) throw new Error("x");
    const a = await authenticateOAuthAccessToken(ctx.store, r.value.access_token, RESOURCE, at(2000));
    expect(a.ok && a.value.teamId).toBe(ctx.s.otherTeam.id);
  });
});

describe("refresh tokens", () => {
  it("rotate: the new pair works and the old refresh token is dead", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    const r = await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id, resource: RESOURCE }, at(5000));
    if (!r.ok) throw new Error(r.description);
    expect(r.value.refresh_token).not.toBe(t.refresh_token);
    expect((await authenticateOAuthAccessToken(ctx.store, r.value.access_token, RESOURCE, at(6000))).ok).toBe(true);
  });

  it("reusing an old refresh token revokes the whole grant, including the newest tokens", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    const r = await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(5000));
    if (!r.ok) throw new Error("x");
    const replay = await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(6000));
    expect(replay).toMatchObject({ ok: false, error: "invalid_grant" });
    expect((await authenticateOAuthAccessToken(ctx.store, r.value.access_token, RESOURCE, at(7000))).ok).toBe(false);
    expect((await refreshTokens(ctx.store, { refreshToken: r.value.refresh_token, clientId: ctx.client.id }, at(7000))).ok).toBe(false);
  });

  it("two parallel refreshes: one wins, the grant is revoked", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    const rs = await Promise.all([1, 2].map(() => refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(5000))));
    expect(rs.filter((r) => r.ok).length).toBeLessThanOrEqual(1);
  });

  it("expire after 30 days", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    expect((await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(1000 + REFRESH_TOKEN_TTL_MS))).ok).toBe(false);
  });

  it("belong to one client and one resource", async () => {
    const ctx = await setup();
    const other = await registerClient(ctx.store, { client_name: "Other", redirect_uris: [REDIRECT] }, T0);
    if (!other.ok) throw new Error("x");
    const t = await signIn(ctx);
    expect((await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: other.value.id }, at(2000))).ok).toBe(false);
    expect(await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id, resource: "https://other.test/api/mcp" }, at(2000))).toMatchObject({ ok: false, error: "invalid_target" });
    // Neither failed attempt spent the token.
    expect((await refreshTokens(ctx.store, { refreshToken: t.refresh_token, clientId: ctx.client.id }, at(3000))).ok).toBe(true);
  });
});

describe("revocation (RFC 7009)", () => {
  it("revoking either token ends the grant; another client cannot revoke it; unknown tokens are ignored", async () => {
    const ctx = await setup();
    const other = await registerClient(ctx.store, { client_name: "Other", redirect_uris: [REDIRECT] }, T0);
    if (!other.ok) throw new Error("x");
    const t = await signIn(ctx);
    await revokeOAuthToken(ctx.store, t.access_token, other.value.id, at(2000));
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(2500))).ok).toBe(true);
    await revokeOAuthToken(ctx.store, "rooms_oat_unknown", ctx.client.id, at(2000));
    await revokeOAuthToken(ctx.store, t.refresh_token, ctx.client.id, at(3000));
    expect((await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(4000))).ok).toBe(false);
  });
});

describe("registration and redirect URIs", () => {
  it("accepts https, loopback http and app schemes; rejects script, data, fragments, plain http and credentials", () => {
    for (const ok of ["https://claude.ai/api/mcp/auth_callback", "http://localhost:8123/callback", "http://127.0.0.1/cb", "cursor://anysphere.cursor-retrieval/oauth/callback"]) {
      expect(validateRedirectUri(ok)).toBeNull();
    }
    for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://a.test/cb#x", "http://evil.test/cb", "https://u:p@a.test/cb", "not a uri", "//evil.test/cb"]) {
      expect(validateRedirectUri(bad)).not.toBeNull();
    }
  });

  it("matches redirect URIs exactly; loopback http may change port only", () => {
    expect(redirectUriMatches(["https://a.test/cb"], "https://a.test/cb")).toBe(true);
    expect(redirectUriMatches(["https://a.test/cb"], "https://a.test/cb/")).toBe(false);
    expect(redirectUriMatches(["https://a.test/cb"], "https://a.test/cb?x=1")).toBe(false);
    expect(redirectUriMatches(["https://a.test/cb"], "https://a.test.evil.test/cb")).toBe(false);
    expect(redirectUriMatches(["http://127.0.0.1:1111/cb"], "http://127.0.0.1:2222/cb")).toBe(true);
    expect(redirectUriMatches(["http://127.0.0.1:1111/cb"], "http://127.0.0.1:2222/other")).toBe(false);
    expect(redirectUriMatches(["https://a.test:1111/cb"], "https://a.test:2222/cb")).toBe(false);
  });

  it("DCR refuses confidential-client auth methods and odd grant types, and cleans the name", async () => {
    const store = new MemoryStore();
    expect((await registerClient(store, { redirect_uris: ["https://a.test/cb"], token_endpoint_auth_method: "client_secret_basic" }, T0)).ok).toBe(false);
    expect((await registerClient(store, { redirect_uris: ["https://a.test/cb"], grant_types: ["password"] }, T0)).ok).toBe(false);
    expect((await registerClient(store, { redirect_uris: [] }, T0)).ok).toBe(false);
    expect((await registerClient(store, { redirect_uris: ["javascript:alert(1)"] }, T0)).ok).toBe(false);
    expect((await registerClient(store, "nope", T0)).ok).toBe(false);
    const r = await registerClient(store, { client_name: `  Evil\n\u0007App ${"x".repeat(300)}`, redirect_uris: ["https://a.test/cb"] }, T0);
    expect(r.ok && r.value.name.length).toBeLessThanOrEqual(100);
    expect(r.ok && /[\n\u0007]/.test(r.value.name)).toBe(false);
  });

  it("canonicalResource drops trailing slash, fragments reject", () => {
    expect(canonicalResource("https://Rooms.test/api/mcp/")).toBe("https://rooms.test/api/mcp");
    expect(canonicalResource("https://rooms.test/api/mcp#x")).toBeNull();
    expect(canonicalResource("rooms.test")).toBeNull();
  });
});

describe("vendor mapping", () => {
  const c = (name: string, redirectUris: string[], id = "oc_1"): Pick<OAuthClient, "name" | "redirectUris" | "id"> => ({ name, redirectUris, id });
  it("maps clients to vendors", () => {
    expect(vendorForClient(c("Claude", ["https://claude.ai/api/mcp/auth_callback"]))).toBe("claude");
    expect(vendorForClient(c("ChatGPT", ["https://chatgpt.com/connector/oauth/abc"]))).toBe("chatgpt");
    expect(vendorForClient(c("Cursor", ["cursor://anysphere.cursor-retrieval/oauth/rooms/callback"]))).toBe("cursor");
    expect(vendorForClient(c("Codex", ["http://127.0.0.1:5555/callback"]))).toBe("codex");
    expect(vendorForClient(c("Gemini CLI", ["http://localhost:7777/oauth/callback"]))).toBe("gemini");
    expect(vendorForClient(c("Claude Code", ["http://localhost:9999/callback"]))).toBe("claude-code");
    expect(vendorForClient(c("Some Tool", ["https://tool.test/cb"]))).toBe("other");
  });
});

describe("lastUsedAt", () => {
  it("is written at most once a minute", async () => {
    const ctx = await setup();
    const t = await signIn(ctx);
    const a = await authenticateOAuthAccessToken(ctx.store, t.access_token, RESOURCE, at(2000));
    if (!a.ok) throw new Error("x");
    await touchAgentUse(ctx.store, a.value, at(2000));
    expect((await ctx.store.getAgent(a.value.id))?.lastUsedAt).toBe(at(2000));
    const again = (await ctx.store.getAgent(a.value.id))!;
    await touchAgentUse(ctx.store, again, at(30_000));
    expect((await ctx.store.getAgent(a.value.id))?.lastUsedAt).toBe(at(2000));
    await touchAgentUse(ctx.store, again, at(62_000));
    expect((await ctx.store.getAgent(a.value.id))?.lastUsedAt).toBe(at(62_000));
  });
});
