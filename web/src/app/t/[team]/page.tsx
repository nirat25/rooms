import { notFound } from "next/navigation";
import { canManageTeam, inEmailList } from "@rooms/core";
import { Hallway } from "@/components/shell/Hallway";
import type { PendingInvite, TeamMember, TeamRoomOption } from "@/components/shell/TeamMenu";
import { createRoomAction, loadHallway, setRoomIdentityAction } from "@/lib/shell-api";
import { loadTeamAccess } from "@/server/access";
import { addTeamMemberAction, cancelTeamInviteAction } from "@/server/actions";
import { inCreationOrder } from "@/server/hallway-build";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const hall = await loadHallway(teamSlug);
  if (!hall) notFound();
  const isOwner = canManageTeam(t.membership, t.team.id);
  const isSiteAdmin = inEmailList(process.env.ROOMS_ADMIN_EMAILS, t.person.email);

  const agents = (await t.store.listAgents({ teamId: t.team.id })).filter((a) => !a.revokedAt);
  const members: TeamMember[] = [];
  for (const m of await t.store.listMemberships({ teamId: t.team.id })) {
    const p = await t.store.getPerson(m.personId);
    if (p) members.push({ id: p.id, name: p.name, email: p.email, owner: m.role === "owner", ais: agents.filter((a) => a.personId === p.id).map((a) => ({ vendor: a.vendor, machine: a.machine })) });
  }

  let teamRooms: TeamRoomOption[] = [];
  let pendingInvites: PendingInvite[] = [];
  if (isOwner) {
    const [allRooms, invites] = await Promise.all([t.store.listRooms(t.team.id), t.store.listTeamInvites({ teamId: t.team.id })]);
    // Only rooms this owner is in: other room names stay private.
    const activeRooms = [];
    for (const r of inCreationOrder(allRooms)) {
      if (!r.archivedAt && (await t.store.isRoomMember(r.id, t.person.id))) activeRooms.push(r);
    }
    teamRooms = activeRooms.map((r) => ({ id: r.id, name: r.name }));
    const roomNamesById = new Map(activeRooms.map((r) => [r.id, r.name]));
    pendingInvites = invites.map((inv) => ({
      email: inv.email,
      roomNames: inv.roomIds.map((id) => roomNamesById.get(id)).filter((n): n is string => !!n),
    }));
  }
  return (
    <Hallway
      hall={hall}
      isOwner={isOwner}
      siteAdmin={isSiteAdmin}
      members={members}
      teamRooms={teamRooms}
      pendingInvites={pendingInvites}
      createRoomAction={createRoomAction}
      setIdentityAction={setRoomIdentityAction}
      addTeamMemberAction={addTeamMemberAction}
      cancelInviteAction={cancelTeamInviteAction}
    />
  );
}
