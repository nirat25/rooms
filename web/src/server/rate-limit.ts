/**
 * Rate limits for sign-in, sign-up, password reset and MCP. The counters are in
 * the store, so every server instance shares them.
 */
import { createHash } from "node:crypto";
import { getStore } from "./store";

const LIMITS = {
  signInEmail: { windowSeconds: 15 * 60, max: 10 },
  signInAddress: { windowSeconds: 15 * 60, max: 30 },
  signUp: { windowSeconds: 60 * 60, max: 10 },
  resetPassword: { windowSeconds: 60 * 60, max: 10 },
  mcp: { windowSeconds: 60, max: 600 },
} as const;

export type LimitKind = keyof typeof LIMITS;

/** Count one try by `subject`. If the store fails, the try is allowed: a limit must not take sign-in down. */
export async function limit(kind: LimitKind, subject: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const open = { allowed: true, retryAfterSeconds: 0 };
  if (process.env.ROOMS_RATE_LIMITS === "off") return open;
  const { windowSeconds, max } = LIMITS[kind];
  // Hashed, so no email, address or token is stored in clear.
  const key = createHash("sha256").update(`${kind}:${subject}`).digest("hex");
  try {
    const store = await getStore();
    return await store.hitRateLimit(key, windowSeconds, max);
  } catch (e) {
    console.error("Rate limit check failed.", e);
    return open;
  }
}

type HeaderSource = Headers | Record<string, string | string[] | undefined> | undefined;

/** The caller's address as the proxy in front reports it. */
export function clientAddress(headers: HeaderSource): string {
  const get = (name: string): string => {
    if (!headers) return "";
    const value = headers instanceof Headers ? headers.get(name) : headers[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  return get("cf-connecting-ip") || get("x-real-ip") || get("x-forwarded-for").split(",")[0]!.trim() || "unknown";
}
