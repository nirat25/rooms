import { jsonResponse, preflight, publicOrigin } from "@/server/oauth-http";
import { protectedResourceMetadata } from "@/server/oauth-public";

export const dynamic = "force-dynamic";

/** RFC 9728 section 3.1: the path-suffixed well-known URL for the resource at /api/mcp. Same document. */
export const GET = (req: Request) => jsonResponse(protectedResourceMetadata(publicOrigin(req)), 200, { "cache-control": "public, max-age=300" });
export const OPTIONS = preflight;
