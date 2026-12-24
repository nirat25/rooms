import { currentPerson } from "@/server/access";
import { computeRoomRev, etagFor, etagMatches } from "@/server/room-rev";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" } as const;

export async function GET(req: Request): Promise<Response> {
  const person = await currentPerson();
  if (!person) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const sp = new URL(req.url).searchParams;
  const team = (sp.get("team") ?? "").trim();
  const room = (sp.get("room") ?? "").trim();
  if (!team || !room) {
    return Response.json({ error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }

  const rev = await computeRoomRev(await getStore(), team, room, person);
  if (!rev) {
    return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  }

  const etag = etagFor(rev);
  if (etagMatches(req.headers.get("if-none-match"), rev)) {
    return new Response(null, { status: 304, headers: { etag, ...NO_STORE } });
  }

  return Response.json({ rev }, { status: 200, headers: { etag, ...NO_STORE } });
}
