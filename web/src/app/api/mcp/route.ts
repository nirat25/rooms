import { createMcpHandler } from "@rooms/mcp";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Built per request: it is cheap, and a failed store init is never cached.
async function handle(req: Request): Promise<Response> {
  const store = await getStore();
  // `ask` stays unset: room_ask answers `not_configured` until it is wired.
  return createMcpHandler({ store, baseUrl: process.env.NEXTAUTH_URL })(req);
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
