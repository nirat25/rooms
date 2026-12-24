import { decisionLog, renderDecisionsMarkdown } from "@rooms/core";
import { loadRoomAccess } from "@/server/access";

export const dynamic = "force-dynamic";

/** DECISIONS.md for this room. Same access as the room page: signed out redirects, anyone else gets 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ team: string; room: string }> }) {
  const { team, room: slug } = await params;
  const access = await loadRoomAccess(team, slug);
  if (!access) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const { store, person, room } = access;

  const [items, links, log] = await Promise.all([
    store.listItems(room.id),
    store.listLinks(room.id),
    decisionLog(store, { type: "person", personId: person.id }, { roomId: room.id, limit: Number.MAX_SAFE_INTEGER }),
  ]);
  const deciders = new Map((log.ok ? log.value : []).map((e) => [e.decisionId, e.decidedBy]));
  const names = new Map<string, string>();
  for (const by of deciders.values()) {
    if (by && !names.has(by.personId)) names.set(by.personId, (await store.getPerson(by.personId))?.name ?? "Unknown");
  }

  const markdown = renderDecisionsMarkdown({
    roomName: room.name,
    items,
    links,
    personName: (id) => names.get(id) ?? "Unknown",
    decidedBy: (id) => deciders.get(id),
    generatedAt: new Date().toISOString(),
  });
  return new Response(markdown, {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": 'attachment; filename="DECISIONS.md"',
      "cache-control": "no-store",
    },
  });
}
