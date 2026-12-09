import { registerClient } from "@rooms/core";
import { jsonResponse, nowIso, oauthError, preflight, readBody } from "@/server/oauth-http";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dynamic Client Registration (RFC 7591). Kept for clients that do not use Client ID Metadata
 * Documents. Public clients only (PKCE, no secret). Open by design, as the MCP flow needs; a
 * registration grants nothing: a person still has to sign in and click Allow.
 */
export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, "json");
  if (!body) return oauthError("invalid_client_metadata", "Send a JSON object of at most 16 KB.");
  const store = await getStore();
  const r = await registerClient(store, body, nowIso());
  if (!r.ok) return oauthError(r.error, r.description);
  const c = r.value;
  return jsonResponse(
    {
      client_id: c.id,
      client_id_issued_at: Math.floor(Date.parse(c.createdAt) / 1000),
      client_name: c.name,
      redirect_uris: c.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "rooms",
    },
    201,
  );
}

export const OPTIONS = preflight;
