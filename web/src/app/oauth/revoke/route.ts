import { revokeOAuthToken } from "@rooms/core";
import { jsonResponse, nowIso, oauthError, preflight, readBody, str } from "@/server/oauth-http";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** RFC 7009 token revocation. Always answers 200 for a well-formed request, so it leaks nothing about which tokens exist. */
export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, "form");
  if (!body) return oauthError("invalid_request", "Malformed or oversized request body.");
  const token = str(body.token);
  const clientId = str(body.client_id);
  if (!token || !clientId) return oauthError("invalid_request", "token and client_id are required.");
  await revokeOAuthToken(await getStore(), token, clientId, nowIso());
  return jsonResponse({}, 200);
}

export const OPTIONS = preflight;
