/**
 * `createMcpHandler(deps)` returns `(request: Request) => Promise<Response>`.
 *
 * Stateless Streamable HTTP: each request gets a new Server and a new
 * WebStandardStreamableHTTPServerTransport (no session ids, JSON replies, no
 * SSE), so it works on serverless hosts. Auth is a bearer agent token resolved
 * by core before the MCP layer sees the request.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { OAUTH_ACCESS_PREFIX, OAUTH_SCOPE, authenticateAgentToken, authenticateOAuthAccessToken, touchAgentUse } from "@rooms/core";
import type { Agent, Principal, Result } from "@rooms/core";
import type { ToolContext } from "./context";
import { createRoomsServer } from "./server";
import type { McpHandlerDeps } from "./types";

const MAX_BODY_BYTES = 1_000_000;

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

/**
 * 401 per the MCP authorization spec and RFC 6750/9728: the challenge names the
 * protected resource metadata, and the scope. A bad (not missing) token adds error="invalid_token".
 */
function unauthorized(message: string, metadataUrl: string, invalidToken: boolean): Response {
  const parts = ['realm="rooms"'];
  if (invalidToken) parts.push('error="invalid_token"', `error_description="${message.replace(/["\\]/g, "")}"`);
  parts.push(`resource_metadata="${metadataUrl}"`, `scope="${OAUTH_SCOPE}"`);
  return json(401, { error: { code: "unauthorized", message } }, { "www-authenticate": `Bearer ${parts.join(", ")}` });
}

/** The canonical URL of this MCP endpoint (the OAuth resource) and its metadata URL. */
export function mcpResource(request: Request, deps: Pick<McpHandlerDeps, "baseUrl" | "resourceUrl">): { resource: string; metadataUrl: string } {
  const base = deps.baseUrl ? new URL(deps.baseUrl) : new URL(request.url);
  const origin = base.origin;
  const resource = deps.resourceUrl ?? `${origin}/api/mcp`;
  return { resource, metadataUrl: `${origin}/.well-known/oauth-protected-resource` };
}

export function bearerToken(request: Request): string | null {
  const h = request.headers.get("authorization");
  const m = h ? /^Bearer\s+(\S+)\s*$/i.exec(h) : null;
  return m ? m[1]! : null;
}

export function createMcpHandler(deps: McpHandlerDeps): (request: Request) => Promise<Response> {
  const now = deps.now ?? (() => new Date().toISOString());

  return async function handle(request: Request): Promise<Response> {
    const { resource, metadataUrl } = mcpResource(request, deps);
    const token = bearerToken(request);
    if (!token) {
      return unauthorized("Missing access token. Sign in with Rooms (OAuth), or send 'Authorization: Bearer <agent token>' with a token from the Rooms web app.", metadataUrl, false);
    }
    // OAuth access tokens are checked for audience, expiry, grant and agent. Anything else is a static agent token.
    const auth: Result<Agent> = token.startsWith(OAUTH_ACCESS_PREFIX)
      ? await authenticateOAuthAccessToken(deps.store, token, resource, now())
      : await authenticateAgentToken(deps.store, token);
    if (!auth.ok) {
      return unauthorized("This token is invalid, expired or has been revoked. Sign in again, or create a new agent token in the Rooms web app.", metadataUrl, true);
    }

    // Stateless mode serves only POST. GET would open a long-lived SSE stream; DELETE ends a session we do not keep.
    if (request.method !== "POST") {
      return json(405, { error: { code: "method_not_allowed", message: "This MCP endpoint accepts POST only (stateless Streamable HTTP)." } }, { allow: "POST" });
    }

    const agent = auth.value;
    await touchAgentUse(deps.store, agent, now());
    const principal: Principal = { type: "agent", agent };
    const ctx: ToolContext = {
      store: deps.store,
      agent,
      principal,
      now,
      ...(deps.baseUrl ? { baseUrl: deps.baseUrl } : {}),
      ...(deps.ask ? { ask: deps.ask } : {}),
      cmd: { store: deps.store, now },
    };

    const server = createRoomsServer(ctx);
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
      maxRequestBodySize: MAX_BODY_BYTES,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request);
    } finally {
      // The JSON response is already built, so closing now is safe.
      await transport.close().catch(() => {});
      await server.close().catch(() => {});
    }
  };
}
