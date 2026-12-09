import { jsonResponse, preflight, publicOrigin } from "@/server/oauth-http";
import { authorizationServerMetadata } from "@/server/oauth-public";

export const dynamic = "force-dynamic";

/** RFC 8414. The issuer is the origin, so the metadata sits at the root well-known path. */
export const GET = (req: Request) => jsonResponse(authorizationServerMetadata(publicOrigin(req)), 200, { "cache-control": "public, max-age=300" });
export const OPTIONS = preflight;
