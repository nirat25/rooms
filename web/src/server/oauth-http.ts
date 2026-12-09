/** Small HTTP helpers shared by the OAuth route handlers. */

/** CORS for the machine endpoints (metadata, register, token, revoke). Browser-based MCP clients need it; no cookies are involved. */
export const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization, MCP-Protocol-Version",
  "access-control-max-age": "86400",
};

export const preflight = (): Response => new Response(null, { status: 204, headers: CORS });

export function jsonResponse(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", pragma: "no-cache", ...CORS, ...extra },
  });
}

export function oauthError(error: string, description: string, status = 400): Response {
  return jsonResponse({ error, error_description: description }, status);
}

/** The public origin: `NEXTAUTH_URL` when set (required in production), else the request's own origin. */
export function publicOrigin(req: Request): string {
  const env = process.env.NEXTAUTH_URL;
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      /* fall through */
    }
  }
  return new URL(req.url).origin;
}

const MAX_BODY_CHARS = 16 * 1024;

/** Read a small urlencoded or JSON body. Null when too large, malformed, or a form parameter repeats. */
export async function readBody(req: Request, kind: "form" | "json"): Promise<Record<string, unknown> | null> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_CHARS) return null;
  const text = await req.text();
  if (text.length > MAX_BODY_CHARS) return null;
  try {
    if (kind === "json") {
      const v = JSON.parse(text);
      return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of new URLSearchParams(text)) {
      if (k in out) return null; // a repeated parameter is a malformed request (RFC 6749 3.2)
      out[k] = v;
    }
    return out;
  } catch {
    return null;
  }
}

export const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

export const nowIso = (): string => new Date().toISOString();
