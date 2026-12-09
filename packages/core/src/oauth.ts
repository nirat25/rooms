/**
 * "Sign in with Rooms" (R3-T8): the OAuth 2.1 logic behind the MCP endpoint's
 * authorization. Pure rules plus Store calls; no HTTP and no sessions here (the
 * web app does those). Web Crypto only.
 *
 * Model:
 * - Client: a registered app (DCR, RFC 7591) or a Client ID Metadata Document
 *   client (the client id is an https URL). Public clients only (PKCE S256).
 * - Authorization code: opaque, stored hashed, single use, 60 s, bound to
 *   client, redirect URI, PKCE challenge, resource, person and team.
 * - Grant: one consent. Binds client, person, team, resource and an Agent.
 * - Access token: opaque, stored hashed, 1 hour. Refresh token: opaque, hashed,
 *   30 days, rotating. Reusing a used refresh token (or a used code) revokes
 *   the whole grant.
 * - Revoking the Agent (tokens page) kills its OAuth tokens: every request
 *   re-reads the Agent.
 */
import { newId } from "./ids";
import { err, ok, type Result } from "./result";
import type { Agent, Vendor } from "./schemas";
import type { Store } from "./store";
import { generateToken, sha256Hex } from "./tokens";

export const OAUTH_SCOPE = "rooms";
export const AUTH_CODE_TTL_MS = 60_000;
export const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** `lastUsedAt` is rewritten at most this often per agent. */
export const LAST_USED_INTERVAL_MS = 60_000;

export const OAUTH_CODE_PREFIX = "rooms_oac_";
export const OAUTH_ACCESS_PREFIX = "rooms_oat_";
export const OAUTH_REFRESH_PREFIX = "rooms_ort_";

// ---------- records ----------

export interface OAuthClient {
  /** DCR: generated id. CIMD: the https URL of the metadata document. */
  id: string;
  /** Shown on the consent page and used as the agent's name. Max 100 characters. */
  name: string;
  redirectUris: string[];
  method: "dcr" | "cimd";
  createdAt: string;
}

export interface OAuthGrant {
  id: string;
  clientId: string;
  personId: string;
  teamId: string;
  agentId: string;
  resource: string;
  scope: string;
  createdAt: string;
  revokedAt?: string;
}

export interface AuthCode {
  /** SHA-256 hex of the code. */
  hash: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  resource: string;
  personId: string;
  teamId: string;
  scope: string;
  /** Id the grant will get when the code is exchanged. */
  grantId: string;
  expiresAt: string;
  /** Set when the code is used. Kept so a second use is detected. */
  usedAt?: string;
}

export interface OAuthToken {
  /** SHA-256 hex of the token. */
  hash: string;
  kind: "access" | "refresh";
  grantId: string;
  expiresAt: string;
  /** Refresh tokens only: set when rotated. */
  usedAt?: string;
}

// ---------- errors (RFC 6749 section 5.2 names) ----------

export type OAuthErrorCode =
  | "invalid_request"
  | "invalid_client"
  | "invalid_grant"
  | "invalid_target"
  | "unsupported_grant_type"
  | "invalid_client_metadata"
  | "invalid_redirect_uri";

export interface OAuthFailure {
  ok: false;
  error: OAuthErrorCode;
  description: string;
}
export type OAuthResult<T> = { ok: true; value: T } | OAuthFailure;
const fail = (error: OAuthErrorCode, description: string): OAuthFailure => ({ ok: false, error, description });
const good = <T>(value: T): OAuthResult<T> => ({ ok: true, value });

// ---------- helpers ----------

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** PKCE S256: BASE64URL(SHA256(verifier)). */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return toBase64Url(new Uint8Array(digest));
}

/** A PKCE verifier is 43 to 128 characters from the RFC 7636 unreserved set. */
export const isValidCodeVerifier = (v: string): boolean => /^[A-Za-z0-9\-._~]{43,128}$/.test(v);
/** A S256 challenge is a base64url SHA-256: exactly 43 characters. */
export const isValidCodeChallenge = (c: string): boolean => /^[A-Za-z0-9\-_]{43}$/.test(c);

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Canonical form of a resource URI (RFC 8707): lowercase scheme and host, no fragment or query, no trailing slash. Null when not valid. */
export function canonicalResource(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return null;
  }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.hash || u.search || u.username || u.password) return null;
  const path = u.pathname.replace(/\/+$/, "");
  return `${u.origin}${path}`;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:", "ftp:", "ws:", "wss:"]);

/**
 * Redirect URI rules (OAuth 2.1 and the MCP spec): https, or http on a
 * loopback host, or a custom app scheme (for example `cursor://...`).
 * No fragments, no credentials, never a script-capable scheme.
 */
export function validateRedirectUri(uri: string): string | null {
  if (typeof uri !== "string" || uri.length === 0 || uri.length > 2048) return "redirect URI must be 1 to 2048 characters";
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return "redirect URI is not a valid absolute URI";
  }
  if (u.hash || uri.includes("#")) return "redirect URI must not contain a fragment";
  if (u.username || u.password) return "redirect URI must not contain credentials";
  if (BLOCKED_SCHEMES.has(u.protocol)) return `redirect URI scheme ${u.protocol} is not allowed`;
  if (u.protocol === "https:") return null;
  if (u.protocol === "http:") return LOOPBACK.has(u.hostname) ? null : "http redirect URIs are allowed on localhost only";
  return null; // custom app scheme
}

/** Redirect URI match is exact string equality, except a loopback http URI may use any port (RFC 8252 section 7.3). */
export function redirectUriMatches(registered: string[], requested: string): boolean {
  if (registered.includes(requested)) return true;
  let r: URL;
  try {
    r = new URL(requested);
  } catch {
    return false;
  }
  if (r.protocol !== "http:" || !LOOPBACK.has(r.hostname)) return false;
  return registered.some((x) => {
    try {
      const u = new URL(x);
      return u.protocol === "http:" && u.hostname === r.hostname && u.pathname === r.pathname && u.search === r.search;
    } catch {
      return false;
    }
  });
}

const cleanName = (s: unknown): string => {
  const t = typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
  return t.slice(0, 100);
};

/** Validate the fields shared by DCR and CIMD. Returns a normalized name and redirect list. */
export function validateClientMetadata(meta: unknown): OAuthResult<{ name: string; redirectUris: string[] }> {
  if (typeof meta !== "object" || meta === null || Array.isArray(meta)) return fail("invalid_client_metadata", "Client metadata must be a JSON object.");
  const m = meta as Record<string, unknown>;
  const uris = m.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > 10) {
    return fail("invalid_redirect_uri", "redirect_uris must be a list of 1 to 10 URIs.");
  }
  for (const u of uris) {
    const e = typeof u === "string" ? validateRedirectUri(u) : "redirect URI must be a string";
    if (e) return fail("invalid_redirect_uri", e);
  }
  if (m.grant_types !== undefined) {
    const g = m.grant_types;
    if (!Array.isArray(g) || g.some((x) => x !== "authorization_code" && x !== "refresh_token")) {
      return fail("invalid_client_metadata", "grant_types may only contain authorization_code and refresh_token.");
    }
  }
  if (m.response_types !== undefined && !(Array.isArray(m.response_types) && m.response_types.every((x) => x === "code"))) {
    return fail("invalid_client_metadata", "response_types may only contain code.");
  }
  const method = m.token_endpoint_auth_method;
  if (method !== undefined && method !== "none") {
    return fail("invalid_client_metadata", "Only token_endpoint_auth_method none (public client with PKCE) is supported.");
  }
  const name = cleanName(m.client_name);
  return good({ name: name || "Unnamed app", redirectUris: [...new Set(uris as string[])] });
}

/** Register a client with Dynamic Client Registration (RFC 7591). Public clients only. */
export async function registerClient(store: Store, meta: unknown, now: string): Promise<OAuthResult<OAuthClient>> {
  const v = validateClientMetadata(meta);
  if (!v.ok) return v;
  const client: OAuthClient = { id: newId("oc"), name: v.value.name, redirectUris: v.value.redirectUris, method: "dcr", createdAt: now };
  await store.putOAuthClient(client);
  return good(client);
}

/** Map a client to the vendor shown in Rooms. The heuristic reads the name and the redirect and id hosts. */
export function vendorForClient(client: Pick<OAuthClient, "name" | "redirectUris" | "id">): Vendor {
  const hosts: string[] = [];
  const schemes: string[] = [];
  for (const raw of [...client.redirectUris, client.id]) {
    try {
      const u = new URL(raw);
      hosts.push(u.hostname.toLowerCase());
      schemes.push(u.protocol);
    } catch {
      /* ignore */
    }
  }
  const hostIs = (d: string) => hosts.some((h) => h === d || h.endsWith(`.${d}`));
  const name = client.name.toLowerCase();
  if (/claude code/.test(name)) return "claude-code";
  if (hostIs("claude.ai") || hostIs("claude.com") || hostIs("anthropic.com")) return "claude";
  if (hostIs("chatgpt.com") || hostIs("openai.com")) return "chatgpt";
  if (schemes.includes("cursor:") || /\bcursor\b/.test(name)) return "cursor";
  if (/\bcodex\b/.test(name)) return "codex";
  if (/\bgemini\b/.test(name)) return "gemini";
  if (/^claude\b/.test(name)) return "claude";
  if (/chatgpt|openai/.test(name)) return "chatgpt";
  return "other";
}

const VENDOR_LABEL: Record<Vendor, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  cursor: "Cursor",
  "claude-code": "Claude Code",
  codex: "Codex",
  gemini: "Gemini CLI",
  other: "",
};

// ---------- authorization codes ----------

export interface AuthorizeInput {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  resource: string;
  personId: string;
  teamId: string;
}

/** Issue a code after the person said Allow. The caller already checked the person's team membership. */
export async function issueAuthCode(store: Store, input: AuthorizeInput, now: string): Promise<OAuthResult<string>> {
  const client = await store.getOAuthClient(input.clientId);
  if (!client) return fail("invalid_client", "Unknown client.");
  if (!redirectUriMatches(client.redirectUris, input.redirectUri)) return fail("invalid_request", "redirect_uri is not registered for this client.");
  if (!isValidCodeChallenge(input.codeChallenge)) return fail("invalid_request", "code_challenge must be a base64url SHA-256 (S256).");
  const resource = canonicalResource(input.resource);
  if (!resource) return fail("invalid_target", "resource is not a valid URI.");
  if (!(await store.getMembership(input.teamId, input.personId))) return fail("invalid_request", "The person is not in that team.");
  const code = generateToken(OAUTH_CODE_PREFIX);
  const rec: AuthCode = {
    hash: await sha256Hex(code),
    clientId: client.id,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    resource,
    personId: input.personId,
    teamId: input.teamId,
    scope: OAUTH_SCOPE,
    grantId: newId("og"),
    expiresAt: new Date(Date.parse(now) + AUTH_CODE_TTL_MS).toISOString(),
  };
  await store.putAuthCode(rec);
  return good(code);
}

export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

async function mintTokens(store: Store, grantId: string, now: string): Promise<TokenResponse> {
  const access = generateToken(OAUTH_ACCESS_PREFIX);
  const refresh = generateToken(OAUTH_REFRESH_PREFIX);
  const t = Date.parse(now);
  await store.putOAuthToken({ hash: await sha256Hex(access), kind: "access", grantId, expiresAt: new Date(t + ACCESS_TOKEN_TTL_MS).toISOString() });
  await store.putOAuthToken({ hash: await sha256Hex(refresh), kind: "refresh", grantId, expiresAt: new Date(t + REFRESH_TOKEN_TTL_MS).toISOString() });
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_TTL_MS / 1000, refresh_token: refresh, scope: OAUTH_SCOPE };
}

async function revokeGrant(store: Store, grantId: string, at: string): Promise<void> {
  const g = await store.getOAuthGrant(grantId);
  if (g && !g.revokedAt) await store.putOAuthGrant({ ...g, revokedAt: at });
}

/** Find this person's agent for the client in the team, or make one. A revoked agent is never revived. */
async function agentForClient(store: Store, client: OAuthClient, personId: string, teamId: string, now: string): Promise<Agent> {
  const existing = (await store.listAgents({ personId, teamId })).find(
    (a) => a.source === "oauth" && a.oauthClientId === client.id && !a.revokedAt,
  );
  if (existing) return existing;
  const vendor = vendorForClient(client);
  const base = (vendor !== "other" && VENDOR_LABEL[vendor]) || client.name;
  const machine = vendor === "claude" || vendor === "chatgpt" ? `${base} (web)` : base;
  const agent: Agent = {
    id: newId("agt"),
    personId,
    teamId,
    vendor,
    machine: machine.slice(0, 100),
    label: base.slice(0, 100),
    // Nobody holds the preimage, so a bearer-token lookup can never match this agent.
    tokenHash: await sha256Hex(generateToken("rooms_unused_")),
    source: "oauth",
    clientName: client.name,
    oauthClientId: client.id,
    createdAt: now,
  };
  await store.putAgent(agent);
  return agent;
}

export interface ExchangeInput {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
  /** Optional per RFC 8707; if sent it must match the code's resource. */
  resource?: string;
}

/** The token endpoint, grant_type=authorization_code. */
export async function exchangeAuthCode(store: Store, input: ExchangeInput, now: string): Promise<OAuthResult<TokenResponse>> {
  const rec = await store.getAuthCode(await sha256Hex(input.code));
  if (!rec) return fail("invalid_grant", "The code is not valid.");
  if (rec.usedAt) {
    // A used code came back: treat it as theft and kill what it produced.
    await revokeGrant(store, rec.grantId, now);
    return fail("invalid_grant", "The code was already used.");
  }
  // Bind checks come before the code is spent, so a wrong client cannot burn a valid code.
  if (!safeEqual(rec.clientId, input.clientId)) return fail("invalid_grant", "The code was issued to another client.");
  if (Date.parse(rec.expiresAt) <= Date.parse(now)) return fail("invalid_grant", "The code has expired.");
  if (!safeEqual(rec.redirectUri, input.redirectUri)) return fail("invalid_grant", "redirect_uri does not match the authorization request.");
  if (!isValidCodeVerifier(input.codeVerifier)) return fail("invalid_grant", "code_verifier is missing or malformed.");
  if (!safeEqual(await pkceChallenge(input.codeVerifier), rec.codeChallenge)) return fail("invalid_grant", "code_verifier does not match the code_challenge.");
  if (input.resource !== undefined) {
    const r = canonicalResource(input.resource);
    if (!r || r !== rec.resource) return fail("invalid_target", "resource does not match the authorization request.");
  }
  if (!(await store.markAuthCodeUsed(rec.hash, now))) {
    await revokeGrant(store, rec.grantId, now);
    return fail("invalid_grant", "The code was already used.");
  }
  const client = await store.getOAuthClient(rec.clientId);
  if (!client) return fail("invalid_client", "Unknown client.");
  if (!(await store.getMembership(rec.teamId, rec.personId))) return fail("invalid_grant", "The person is no longer in the team.");
  const agent = await agentForClient(store, client, rec.personId, rec.teamId, now);
  await store.putOAuthGrant({
    id: rec.grantId,
    clientId: client.id,
    personId: rec.personId,
    teamId: rec.teamId,
    agentId: agent.id,
    resource: rec.resource,
    scope: rec.scope,
    createdAt: now,
  });
  return good(await mintTokens(store, rec.grantId, now));
}

export interface RefreshInput {
  refreshToken: string;
  clientId: string;
  resource?: string;
}

/** The token endpoint, grant_type=refresh_token. Rotates: the old refresh token dies; reusing it kills the grant. */
export async function refreshTokens(store: Store, input: RefreshInput, now: string): Promise<OAuthResult<TokenResponse>> {
  const hash = await sha256Hex(input.refreshToken);
  const tok = await store.getOAuthToken(hash);
  if (!tok || tok.kind !== "refresh") return fail("invalid_grant", "The refresh token is not valid.");
  const grant = await store.getOAuthGrant(tok.grantId);
  if (!grant || !safeEqual(grant.clientId, input.clientId)) return fail("invalid_grant", "The refresh token was issued to another client.");
  if (grant.revokedAt) return fail("invalid_grant", "This sign-in was revoked.");
  if (tok.usedAt) {
    await revokeGrant(store, grant.id, now);
    return fail("invalid_grant", "The refresh token was already used. This sign-in is now revoked.");
  }
  if (Date.parse(tok.expiresAt) <= Date.parse(now)) return fail("invalid_grant", "The refresh token has expired.");
  if (input.resource !== undefined) {
    const r = canonicalResource(input.resource);
    if (!r || r !== grant.resource) return fail("invalid_target", "resource does not match the original grant.");
  }
  const agent = await store.getAgent(grant.agentId);
  if (!agent || agent.revokedAt) return fail("invalid_grant", "This sign-in was revoked.");
  if (!(await store.getMembership(grant.teamId, grant.personId))) return fail("invalid_grant", "The person is no longer in the team.");
  if (!(await store.markOAuthTokenUsed(hash, now))) {
    await revokeGrant(store, grant.id, now);
    return fail("invalid_grant", "The refresh token was already used. This sign-in is now revoked.");
  }
  return good(await mintTokens(store, grant.id, now));
}

/** RFC 7009. Revoking either token of a grant ends the whole grant. Unknown tokens are not an error. Another client's token is left alone. */
export async function revokeOAuthToken(store: Store, token: string, clientId: string, now: string): Promise<void> {
  const tok = await store.getOAuthToken(await sha256Hex(token));
  if (!tok) return;
  const grant = await store.getOAuthGrant(tok.grantId);
  if (!grant || !safeEqual(grant.clientId, clientId)) return;
  await revokeGrant(store, grant.id, now);
}

/**
 * Resolve an OAuth access token for the MCP server. Checks: known access
 * token, not expired, grant not revoked, audience equals this server's
 * resource, agent not revoked, person still in the team. All failures look the same.
 */
export async function authenticateOAuthAccessToken(
  store: Store,
  token: string,
  resource: string,
  now: string,
): Promise<Result<Agent>> {
  const denied = err("forbidden", "Invalid or revoked access token.");
  if (!token.startsWith(OAUTH_ACCESS_PREFIX)) return denied;
  const tok = await store.getOAuthToken(await sha256Hex(token));
  if (!tok || tok.kind !== "access" || Date.parse(tok.expiresAt) <= Date.parse(now)) return denied;
  const grant = await store.getOAuthGrant(tok.grantId);
  if (!grant || grant.revokedAt) return denied;
  const want = canonicalResource(resource);
  if (!want || grant.resource !== want) return denied;
  const agent = await store.getAgent(grant.agentId);
  if (!agent || agent.revokedAt || agent.personId !== grant.personId || agent.teamId !== grant.teamId) return denied;
  if (!(await store.getMembership(grant.teamId, grant.personId))) return denied;
  return ok(agent);
}

/** Record that an agent made a call. Writes at most once per LAST_USED_INTERVAL_MS. Best effort: errors are ignored. */
export async function touchAgentUse(store: Store, agent: Agent, now: string): Promise<void> {
  if (agent.lastUsedAt && Date.parse(now) - Date.parse(agent.lastUsedAt) < LAST_USED_INTERVAL_MS) return;
  try {
    await store.touchAgent(agent.id, now);
  } catch {
    /* a setup check must never fail a call */
  }
}
