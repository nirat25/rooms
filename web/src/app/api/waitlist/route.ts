import { isPublicSite } from "@/lib/site";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60_000;
const MAX_TRIES = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const g = globalThis as typeof globalThis & { __roomsWaitlistHits?: Map<string, number[]> };

/** Best-effort per-IP limit, kept in this process only. Counts every try, valid or not. */
function limited(ip: string, now: number): boolean {
  const hits = (g.__roomsWaitlistHits ??= new Map<string, number[]>());
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_TRIES) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  return false;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!isPublicSite()) return new Response(null, { status: 404 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  if (limited(ip, Date.now())) return json({ error: "Too many tries. Try again later." }, 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Enter a valid email." }, 400);
  }
  const { email, website } = (body ?? {}) as { email?: unknown; website?: unknown };

  // Honeypot: real people never fill this field. Answer like success, store nothing.
  if (typeof website === "string" && website.trim() !== "") return json({ ok: true });

  const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!clean || clean.length > 254 || !EMAIL.test(clean)) return json({ error: "Enter a valid email." }, 400);

  try {
    const store = await getStore();
    await store.addWaitlistEmail(clean, new Date().toISOString());
  } catch {
    // Never log the email. A generic message only.
    console.error("waitlist: could not store an address");
    return json({ error: "Something went wrong. Try again later." }, 500);
  }
  return json({ ok: true });
}
