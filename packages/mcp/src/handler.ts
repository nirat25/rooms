/**
 * `createMcpHandler(deps)` returns `(request: Request) => Promise<Response>`.
 *
 * Stateless Streamable HTTP: each request gets a new Server and a new
 * WebStandardStreamableHTTPServerTransport (no session ids, JSON replies, no
 * SSE), so it works on serverless hosts. Auth is a bearer agent token resolved
 * by core before the MCP layer sees the request.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateAgentToken } from "@rooms/core";
import type { Principal } from "@rooms/core";
import type { ToolContext } from "./context";
import { createRoomsServer } from "./server";
import type { McpHandlerDeps } from "./types";

const MAX_BODY_BYTES = 1_000_000;

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

const unauthorized = (message: string): Response =>
  json(401, { error: { code: "unauthorized", message } }, { "www-authenticate": 'Bearer realm="rooms"' });

export function bearerToken(request: Request): string | null {
  const h = request.headers.get("authorization");
  const m = h ? /^Bearer\s+(\S+)\s*$/i.exec(h) : null;
  return m ? m[1]! : null;
}

export function createMcpHandler(deps: McpHandlerDeps): (request: Request) => Promise<Response> {
  const now = deps.now ?? (() => new Date().toISOString());

  return async function handle(request: Request): Promise<Response> {
    const token = bearerToken(request);
    if (!token) {
      return unauthorized("Missing agent token. Send the header 'Authorization: Bearer <agent token>'. Create a token in the Rooms web app.");
    }
    const auth = await authenticateAgentToken(deps.store, token);
    if (!auth.ok) {
      return unauthorized("This agent token is invalid or has been revoked. Create a new one in the Rooms web app.");
    }

    // Stateless mode serves only POST. GET would open a long-lived SSE stream; DELETE ends a session we do not keep.
    if (request.method !== "POST") {
      return json(405, { error: { code: "method_not_allowed", message: "This MCP endpoint accepts POST only (stateless Streamable HTTP)." } }, { allow: "POST" });
    }

    const agent = auth.value;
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
