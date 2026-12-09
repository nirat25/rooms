import { exchangeAuthCode, refreshTokens } from "@rooms/core";
import { jsonResponse, nowIso, oauthError, preflight, readBody, str } from "@/server/oauth-http";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The token endpoint. Public clients only: the client proves itself with PKCE, not a secret.
 * Supports authorization_code and refresh_token (rotating).
 */
export async function POST(req: Request): Promise<Response> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return oauthError("invalid_request", "Send the request as application/x-www-form-urlencoded.");
  }
  if (req.headers.get("authorization")) {
    return oauthError("invalid_client", "Only public clients are supported: send client_id in the body and no Authorization header.", 401);
  }
  const body = await readBody(req, "form");
  if (!body) return oauthError("invalid_request", "Malformed or oversized request body.");
  if (str(body.client_secret)) return oauthError("invalid_client", "Only public clients are supported (token_endpoint_auth_method none).", 401);
  const clientId = str(body.client_id);
  if (!clientId) return oauthError("invalid_request", "client_id is required.");

  const store = await getStore();
  const now = nowIso();
  const resource = str(body.resource);

  if (body.grant_type === "authorization_code") {
    const code = str(body.code);
    const verifier = str(body.code_verifier);
    const redirectUri = str(body.redirect_uri);
    if (!code || !verifier || !redirectUri) return oauthError("invalid_request", "code, redirect_uri and code_verifier are required.");
    const r = await exchangeAuthCode(store, { code, clientId, redirectUri, codeVerifier: verifier, ...(resource ? { resource } : {}) }, now);
    return r.ok ? jsonResponse(r.value) : oauthError(r.error, r.description, r.error === "invalid_client" ? 401 : 400);
  }
  if (body.grant_type === "refresh_token") {
    const refreshToken = str(body.refresh_token);
    if (!refreshToken) return oauthError("invalid_request", "refresh_token is required.");
    const r = await refreshTokens(store, { refreshToken, clientId, ...(resource ? { resource } : {}) }, now);
    return r.ok ? jsonResponse(r.value) : oauthError(r.error, r.description, r.error === "invalid_client" ? 401 : 400);
  }
  return oauthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
}

export const OPTIONS = preflight;
