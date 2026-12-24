import { buildTeamExport, canManageTeam, isPeopleOnly, type Person } from "@rooms/core";
import { currentPerson, loadTeamAccess } from "@/server/access";

const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

/** The team's data as one file, for team owners only. Anyone else sees "not found". */
export async function GET(_request: Request, { params }: { params: Promise<{ team: string }> }) {
  if (!(await currentPerson())) return notFound();
  const t = await loadTeamAccess((await params).team);
  if (!t || !canManageTeam(t.membership, t.team.id)) return notFound();
  const { store, team, person } = t;

  const members: (Person & { role: "owner" | "member" })[] = [];
  for (const m of await store.listMemberships({ teamId: team.id })) {
    const p = await store.getPerson(m.personId);
    if (p) members.push({ ...p, role: m.role });
  }
  const rooms = [];
  for (const room of await store.listRooms(team.id)) {
    // A people-only room the owner is not in stays private, as everywhere else.
    if (isPeopleOnly(room) && !(await store.isRoomMember(room.id, person.id))) continue;
    rooms.push({ room, items: await store.listItems(room.id), links: await store.listLinks(room.id) });
  }

  const data = buildTeamExport({ team, members, rooms, exportedAt: new Date().toISOString(), exportedBy: person });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${team.slug}-export.json"`,
      "cache-control": "no-store",
    },
  });
}
