import { createMcpHandler } from "@rooms/mcp";
import { limit } from "@/server/rate-limit";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Built per request: it is cheap, and a failed store init is never cached.
async function handle(req: Request): Promise<Response> {
  // Counted per token. A request without one gets the handler's 401.
  const token = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (token) {
    const { allowed, retryAfterSeconds } = await limit("mcp", token);
    if (!allowed) {
      return Response.json(
        { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests. Wait and try again." } },
        { status: 429, headers: { "retry-after": String(retryAfterSeconds) } },
      );
    }
  }
  const store = await getStore();
  // `ask` stays unset: room_ask is not offered until it is wired.
  return createMcpHandler({ store, baseUrl: process.env.NEXTAUTH_URL })(req);
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
