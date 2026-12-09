import { jsonResponse, preflight, publicOrigin } from "@/server/oauth-http";
import { protectedResourceMetadata } from "@/server/oauth-public";

export const dynamic = "force-dynamic";

/** RFC 9728. The MCP server's 401 points here. */
export const GET = (req: Request) => jsonResponse(protectedResourceMetadata(publicOrigin(req)), 200, { "cache-control": "public, max-age=300" });
export const OPTIONS = preflight;
