/**
 * Rate limits for sign-in, sign-up, password reset and MCP. The counters are in
 * the store, so every server instance shares them.
 */
import { createHash } from "node:crypto";
import { getStore } from "./store";

const LIMITS = {
  /** One email from one address. */
  signInPair: { windowSeconds: 15 * 60, max: 10 },
  /** One email from everywhere: a ceiling against many addresses guessing one password. */
  signInEmail: { windowSeconds: 15 * 60, max: 100 },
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

/**
 * Count one try by the caller's address. With no known address (no proxy in front, or a local
 * network) the try is allowed: one shared count would lock everyone out together.
 */
export async function limitByAddress(kind: LimitKind, headers: HeaderSource): Promise<boolean> {
  const address = clientAddress(headers);
  return address === "unknown" || (await limit(kind, address)).allowed;
}

type HeaderSource = Headers | Record<string, string | string[] | undefined> | undefined;

const onWorkers = (): boolean => globalThis.navigator?.userAgent === "Cloudflare-Workers";
/** Loopback, private and link-local: the address of a container gateway or a LAN, not of one visitor. */
const LOCAL = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i;

/**
 * The caller's address as the proxy in front reports it, or "unknown". `cf-connecting-ip` counts only
 * on Cloudflare Workers; anywhere else a client could send it. A local address is "unknown" too,
 * because many visitors would share it.
 */
export function clientAddress(headers: HeaderSource): string {
  const get = (name: string): string => {
    if (!headers) return "";
    const value = headers instanceof Headers ? headers.get(name) : headers[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const address = (onWorkers() && get("cf-connecting-ip")) || get("x-real-ip") || get("x-forwarded-for").split(",")[0]!.trim();
  return !address || LOCAL.test(address.replace(/^::ffff:/i, "")) ? "unknown" : address;
}
