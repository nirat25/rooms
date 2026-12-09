import { MemoryStore, pkceChallenge, registerClient } from "@rooms/core";
import { beforeAll, describe, expect, it } from "vitest";
import { cimdUrlProblem, isPublicIp, parseClientMetadataDocument } from "./oauth-cimd";
import { checkAuthorizeRequest, consentToken, isSameOriginPost, redirectBack, resolveClient, verifyConsentToken, type AuthorizeParams } from "./oauth";
import { authorizationServerMetadata, mcpAddress, protectedResourceMetadata } from "./oauth-public";

const ORIGIN = "https://rooms.test";
const NOW = "2026-12-08T10:00:00.000Z";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";

beforeAll(() => {
  process.env.NEXTAUTH_SECRET = "unit-test-secret";
});

async function setup() {
  const store = new MemoryStore();
  const reg = await registerClient(store, { client_name: "Claude", redirect_uris: [REDIRECT] }, NOW);
  if (!reg.ok) throw new Error("x");
  const challenge = await pkceChallenge("v".repeat(64));
  const q = (o: Record<string, string | string[] | undefined> = {}) => ({
    response_type: "code",
    client_id: reg.value.id,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "st",
    resource: `${ORIGIN}/api/mcp`,
    ...o,
  });
  return { store, client: reg.value, q };
}

describe("metadata documents", () => {
  it("point at each other and advertise S256, public clients, CIMD and iss", () => {
    const rs = protectedResourceMetadata(`${ORIGIN}/some/page`);
    expect(rs.resource).toBe(`${ORIGIN}/api/mcp`);
    expect(rs.authorization_servers).toEqual([ORIGIN]);
    const as = authorizationServerMetadata(ORIGIN);
    expect(as.issuer).toBe(ORIGIN);
    expect(as.code_challenge_methods_supported).toEqual(["S256"]);
    expect(as.token_endpoint_auth_methods_supported).toEqual(["none"]);
    expect(as.client_id_metadata_document_supported).toBe(true);
    expect(as.authorization_response_iss_parameter_supported).toBe(true);
    expect(mcpAddress("https://rooms.test/")).toBe("https://rooms.test/api/mcp");
  });
});

describe("authorize request checks", () => {
  it("accepts a good request", async () => {
    const { store, q } = await setup();
    expect((await checkAuthorizeRequest(store, q(), NOW, ORIGIN)).kind).toBe("ok");
  });

  it("never redirects for an unknown client or an unregistered redirect URI (open-redirect guard)", async () => {
    const { store, q } = await setup();
    for (const bad of [
      q({ client_id: "nope" }),
      q({ client_id: undefined }),
      q({ redirect_uri: "https://evil.test/cb" }),
      q({ redirect_uri: "https://claude.ai/api/mcp/auth_callback/../evil" }),
      q({ redirect_uri: "https://claude.ai.evil.test/api/mcp/auth_callback" }),
      q({ redirect_uri: "//evil.test" }),
      q({ redirect_uri: "javascript:alert(1)" }),
      q({ redirect_uri: `${REDIRECT}?next=https://evil.test` }),
      q({ redirect_uri: [REDIRECT, "https://evil.test/cb"] }),
    ]) {
      expect((await checkAuthorizeRequest(store, bad, NOW, ORIGIN)).kind, JSON.stringify(bad.redirect_uri)).toBe("fatal");
    }
  });

  it("returns errors to the verified redirect URI for PKCE, response type and resource problems", async () => {
    const { store, q } = await setup();
    for (const [bad, error] of [
      [q({ code_challenge: undefined }), "invalid_request"],
      [q({ code_challenge_method: "plain" }), "invalid_request"],
      [q({ code_challenge_method: undefined }), "invalid_request"],
      [q({ code_challenge: "short" }), "invalid_request"],
      [q({ response_type: "token" }), "unsupported_response_type"],
      [q({ resource: "https://other.test/api/mcp" }), "invalid_target"],
      [q({ resource: "not a url" }), "invalid_target"],
    ] as const) {
      const r = await checkAuthorizeRequest(store, bad, NOW, ORIGIN);
      expect(r).toMatchObject({ kind: "redirect-error", redirectUri: REDIRECT, error, state: "st" });
    }
  });

  it("takes the only registered redirect URI when none is given, and defaults the resource", async () => {
    const { store, q } = await setup();
    const r = await checkAuthorizeRequest(store, q({ redirect_uri: undefined, resource: undefined }), NOW, ORIGIN);
    expect(r.kind).toBe("ok");
  });

  it("redirectBack adds iss and keeps existing query", () => {
    const u = new URL(redirectBack("https://a.test/cb?x=1", ORIGIN, { code: "c", state: undefined }));
    expect(u.searchParams.get("x")).toBe("1");
    expect(u.searchParams.get("code")).toBe("c");
    expect(u.searchParams.get("iss")).toBe(ORIGIN);
    expect(u.searchParams.has("state")).toBe(false);
  });
});

describe("consent CSRF token", () => {
  const p: AuthorizeParams = { clientId: "c", redirectUri: REDIRECT, codeChallenge: "x".repeat(43), resource: `${ORIGIN}/api/mcp`, state: "s" };
  it("verifies for the same person and request only", () => {
    const t = consentToken("p1", p, 1_000_000_000_000);
    const at = 1_000_000_000_000 + 1000;
    expect(verifyConsentToken(t, "p1", p, at)).toBe(true);
    expect(verifyConsentToken(t, "p2", p, at)).toBe(false);
    expect(verifyConsentToken(t, "p1", { ...p, redirectUri: "https://evil.test/cb" }, at)).toBe(false);
    expect(verifyConsentToken(t, "p1", { ...p, codeChallenge: "y".repeat(43) }, at)).toBe(false);
    expect(verifyConsentToken(t, "p1", { ...p, state: "other" }, at)).toBe(false);
    expect(verifyConsentToken(undefined, "p1", p, at)).toBe(false);
    expect(verifyConsentToken("garbage", "p1", p, at)).toBe(false);
    expect(verifyConsentToken(`${t}x`, "p1", p, at)).toBe(false);
  });
  it("expires after 30 minutes", () => {
    const t = consentToken("p1", p, 1_000_000_000_000);
    expect(verifyConsentToken(t, "p1", p, 1_000_000_000_000 + 31 * 60_000)).toBe(false);
  });
  it("same-origin check refuses a foreign or missing origin", () => {
    const req = (h: Record<string, string>) => new Request("https://rooms.test/oauth/consent", { method: "POST", headers: h });
    expect(isSameOriginPost(req({ origin: ORIGIN }), ORIGIN)).toBe(true);
    expect(isSameOriginPost(req({ origin: "https://evil.test" }), ORIGIN)).toBe(false);
    expect(isSameOriginPost(req({ origin: "null" }), ORIGIN)).toBe(false);
    expect(isSameOriginPost(req({}), ORIGIN)).toBe(false);
    expect(isSameOriginPost(req({ "sec-fetch-site": "cross-site" }), ORIGIN)).toBe(false);
  });
});

describe("Client ID Metadata Documents", () => {
  it("accepts a public https URL with a path; rejects the dangerous shapes", () => {
    expect(cimdUrlProblem("https://claude.ai/oauth/mcp-client.json")).toBeNull();
    for (const bad of [
      "http://claude.ai/x.json",
      "https://claude.ai/",
      "https://claude.ai",
      "https://user:pw@claude.ai/x.json",
      "https://claude.ai/x.json#frag",
      "https://claude.ai:8443/x.json",
      "https://claude.ai/a/../x.json",
      "https://localhost/x.json",
      "https://127.0.0.1/x.json",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/x.json",
      "https://app.internal/x.json",
      "not a url",
    ]) {
      expect(cimdUrlProblem(bad), bad).not.toBeNull();
    }
  });

  it("blocks private, loopback, link-local, metadata and mapped addresses", () => {
    for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.5.5", "192.168.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "2002:7f00:1::", "2001:db8::1", "not-an-ip"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
    for (const ip of ["8.8.8.8", "160.79.104.10", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
      expect(isPublicIp(ip), ip).toBe(true);
    }
  });

  it("accepts a document whose client_id equals its URL; rejects a mismatch, secrets and bad redirects", () => {
    const id = "https://app.test/client.json";
    const doc = (o: object) => JSON.stringify({ client_id: id, client_name: "App", redirect_uris: ["https://app.test/cb"], ...o });
    expect(parseClientMetadataDocument(id, doc({}), NOW)).toMatchObject({ ok: true, client: { id, name: "App", method: "cimd" } });
    expect(parseClientMetadataDocument(id, doc({ client_id: "https://app.test/other.json" }), NOW).ok).toBe(false);
    expect(parseClientMetadataDocument(id, doc({ token_endpoint_auth_method: "client_secret_basic" }), NOW).ok).toBe(false);
    expect(parseClientMetadataDocument(id, doc({ redirect_uris: ["javascript:alert(1)"] }), NOW).ok).toBe(false);
    expect(parseClientMetadataDocument(id, "not json", NOW).ok).toBe(false);
  });

  it("resolveClient refuses a bad URL without fetching, and a CIMD id never matches a DCR record", async () => {
    const store = new MemoryStore();
    expect((await resolveClient(store, "https://127.0.0.1/x.json", NOW)).ok).toBe(false);
    expect((await resolveClient(store, "unknown-id", NOW)).ok).toBe(false);
  });
});
