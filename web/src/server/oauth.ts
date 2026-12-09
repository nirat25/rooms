/**
 * Server logic for the OAuth authorize and consent step (R3-T8): resolve the client (DCR or
 * Client ID Metadata Document), validate the authorization request in the order the spec needs
 * (client and redirect URI first, never redirecting to an unverified URI), and CSRF tokens.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  canonicalResource,
  isValidCodeChallenge,
  redirectUriMatches,
  type OAuthClient,
  type Store,
} from "@rooms/core";
import { cimdUrlProblem, fetchClientMetadataDocument, looksLikeCimdId, parseClientMetadataDocument } from "./oauth-cimd";
import { mcpAddress } from "./oauth-public";

const CIMD_CACHE_MS = 5 * 60 * 1000;

export type ClientLookup = { ok: true; client: OAuthClient } | { ok: false; description: string };

/** Find the client. An https client id is a metadata document (fetched safely, cached 5 minutes); anything else is a registered id. */
export async function resolveClient(store: Store, clientId: string, now: string): Promise<ClientLookup> {
  if (looksLikeCimdId(clientId)) {
    const problem = cimdUrlProblem(clientId);
    if (problem) return { ok: false, description: problem };
    const cached = await store.getOAuthClient(clientId);
    if (cached && cached.method === "cimd" && Date.parse(now) - Date.parse(cached.createdAt) < CIMD_CACHE_MS) {
      return { ok: true, client: cached };
    }
    const fetched = await fetchClientMetadataDocument(clientId);
    if (!fetched.ok) return { ok: false, description: fetched.description };
    const parsed = parseClientMetadataDocument(clientId, fetched.text, now);
    if (!parsed.ok) return { ok: false, description: parsed.description };
    await store.putOAuthClient(parsed.client);
    return { ok: true, client: parsed.client };
  }
  const client = await store.getOAuthClient(clientId);
  if (!client || client.method !== "dcr") return { ok: false, description: "This app is not registered with Rooms." };
  return { ok: true, client };
}

export interface AuthorizeParams {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  resource: string;
  state: string | undefined;
}

export type AuthorizeCheck =
  /** The request cannot be trusted enough to redirect: show a page, never redirect. */
  | { kind: "fatal"; message: string }
  /** The redirect URI is verified; the error goes back to the app (RFC 6749 4.1.2.1). */
  | { kind: "redirect-error"; redirectUri: string; error: string; description: string; state: string | undefined }
  | { kind: "ok"; client: OAuthClient; params: AuthorizeParams };

type Raw = Record<string, string | string[] | undefined>;

/** Validate an authorization request. `raw` comes from the query (GET) or the consent form (POST); both are untrusted. */
export async function checkAuthorizeRequest(store: Store, raw: Raw, now: string, origin: string): Promise<AuthorizeCheck> {
  for (const v of Object.values(raw)) {
    if (Array.isArray(v)) return { kind: "fatal", message: "This sign-in link is malformed (a parameter appears twice)." };
  }
  const get = (k: string) => (typeof raw[k] === "string" && (raw[k] as string).length > 0 ? (raw[k] as string) : undefined);
  const clientId = get("client_id");
  if (!clientId) return { kind: "fatal", message: "This sign-in link has no app (client_id)." };
  const looked = await resolveClient(store, clientId, now);
  if (!looked.ok) return { kind: "fatal", message: looked.description };
  const client = looked.client;

  // The redirect URI is checked before anything can redirect.
  let redirectUri = get("redirect_uri");
  if (redirectUri === undefined) {
    if (client.redirectUris.length !== 1) return { kind: "fatal", message: "This sign-in link has no redirect_uri." };
    redirectUri = client.redirectUris[0]!;
  }
  if (!redirectUriMatches(client.redirectUris, redirectUri)) {
    return { kind: "fatal", message: "This sign-in link asks to return to an address the app did not register." };
  }

  const state = get("state");
  const fail = (error: string, description: string): AuthorizeCheck => ({ kind: "redirect-error", redirectUri: redirectUri!, error, description, state });
  if (get("response_type") !== "code") return fail("unsupported_response_type", "response_type must be code.");
  const challenge = get("code_challenge");
  if (!challenge) return fail("invalid_request", "code_challenge is required (PKCE).");
  if (get("code_challenge_method") !== "S256") return fail("invalid_request", "code_challenge_method must be S256.");
  if (!isValidCodeChallenge(challenge)) return fail("invalid_request", "code_challenge is not a valid S256 challenge.");

  const mine = mcpAddress(origin);
  const requested = get("resource");
  if (requested !== undefined && canonicalResource(requested) !== canonicalResource(mine)) {
    return fail("invalid_target", `resource must be ${mine}.`);
  }
  return { kind: "ok", client, params: { clientId: client.id, redirectUri, codeChallenge: challenge, resource: mine, state } };
}

/** Build the redirect back to the app. Adds `iss` (RFC 9207). */
export function redirectBack(redirectUri: string, origin: string, fields: Record<string, string | undefined>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) u.searchParams.set(k, v);
  u.searchParams.set("iss", origin);
  return u.toString();
}

// ----- CSRF -----

const CSRF_MAX_AGE_MS = 30 * 60 * 1000;

function secret(): string {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set.");
  return s;
}

function mac(personId: string, ts: string, p: AuthorizeParams): string {
  const key = JSON.stringify([p.clientId, p.redirectUri, p.codeChallenge, p.state ?? "", p.resource]);
  return createHmac("sha256", secret()).update(`oauth-consent|${personId}|${ts}|${key}`).digest("base64url");
}

/** A token bound to the signed-in person and to this exact authorization request. */
export function consentToken(personId: string, p: AuthorizeParams, nowMs = Date.now()): string {
  const ts = String(nowMs);
  return `${ts}.${mac(personId, ts, p)}`;
}

export function verifyConsentToken(token: string | undefined, personId: string, p: AuthorizeParams, nowMs = Date.now()): boolean {
  if (!token) return false;
  const [ts, sig] = token.split(".");
  if (!ts || !sig || !/^\d{10,16}$/.test(ts)) return false;
  const age = nowMs - Number(ts);
  if (age < -60_000 || age > CSRF_MAX_AGE_MS) return false;
  const want = Buffer.from(mac(personId, ts, p));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The consent POST must come from this site. Browsers send Origin on form posts; a missing or foreign Origin is refused. */
export function isSameOriginPost(req: Request, origin: string): boolean {
  const o = req.headers.get("origin");
  if (o) return o === origin;
  return req.headers.get("sec-fetch-site") === "same-origin";
}
