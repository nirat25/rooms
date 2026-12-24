import { buildTeamExport, canManageTeam, isPeopleOnly, personIdsIn, type Person } from "@rooms/core";
import { currentPerson, loadTeamAccess } from "@/server/access";
import { audit } from "@/server/audit";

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
  let roomsLeftOut = 0;
  for (const room of await store.listRooms(team.id)) {
    // A people-only room the owner is not in stays private, as everywhere else. The file says how many.
    if (isPeopleOnly(room) && !(await store.isRoomMember(room.id, person.id))) {
      roomsLeftOut += 1;
      continue;
    }
    rooms.push({ room, items: await store.listItems(room.id), links: await store.listLinks(room.id) });
  }
  // People who wrote here and have since left: name only.
  const formerMembers: { id: string; name: string }[] = [];
  const current = new Set(members.map((m) => m.id));
  for (const id of personIdsIn(rooms.map((r) => r.items))) {
    if (current.has(id)) continue;
    const p = await store.getPerson(id);
    if (p) formerMembers.push({ id: p.id, name: p.name });
  }

  const data = buildTeamExport({ team, members, formerMembers, rooms, roomsLeftOut, exportedAt: new Date().toISOString(), exportedBy: person });
  await audit(store, team.id, person, "team.exported");
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${team.slug}-export.json"`,
      "cache-control": "no-store",
    },
  });
}
