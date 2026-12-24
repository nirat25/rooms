import { createHash, timingSafeEqual } from "node:crypto";
import { dailyNote, listWebhookRooms, postToWebhook, postingWebhook } from "@/server/notify";
import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** The daily note to each room's chat. Called by a scheduler with `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  const store = await getStore();
  try {
    await store.pruneRateLimits(new Date(Date.now() - 24 * 60 * 60 * 1000));
  } catch {
    console.warn("Could not prune rate limit counters.");
  }
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const origin = process.env.NEXTAUTH_URL?.replace(/\/+$/, "") || new URL(request.url).origin;
  let rooms = 0;
  let posted = 0;
  for (const roomId of await listWebhookRooms(store)) {
    try {
      const url = await postingWebhook(store, roomId);
      if (!url) continue;
      rooms++;
      const note = await dailyNote(store, roomId, since, origin);
      if (note && (await postToWebhook(url, note))) posted++;
    } catch {
      console.warn("Daily note failed for one room.");
    }
  }
  return Response.json({ rooms, posted });
}
