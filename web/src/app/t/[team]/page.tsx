import { notFound } from "next/navigation";
import { canManageTeam, inEmailList } from "@rooms/core";
import { Hallway, type PendingInvite, type TeamMember, type TeamRoomOption } from "@/components/shell/Hallway";
import { createRoomAction, loadHallway, setRoomIdentityAction } from "@/lib/shell-api";
import { loadTeamAccess } from "@/server/access";
import { addTeamMemberAction, cancelTeamInviteAction, setInviteOnlyAction } from "@/server/actions";
import { inCreationOrder } from "@/server/hallway-build";
import { planUsage } from "@/server/plan-limits";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const hall = await loadHallway(teamSlug);
  if (!hall) notFound();
  const isOwner = canManageTeam(t.membership, t.team.id);
  const isSiteAdmin = inEmailList(process.env.ROOMS_ADMIN_EMAILS, t.person.email);

  const members: TeamMember[] = [];
  for (const m of await t.store.listMemberships({ teamId: t.team.id })) {
    const p = await t.store.getPerson(m.personId);
    if (p) members.push({ id: p.id, name: p.name, email: p.email, owner: m.role === "owner" });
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
  const inviteOnly = isSiteAdmin && (await t.store.getSetting("signup_invite_only")) === "1";

  const usage = await planUsage(t.store, t.team.id);

  return (
    <Hallway
      hall={hall}
      isOwner={isOwner}
      plan={usage ? { usage, canChange: isSiteAdmin } : undefined}
      members={members}
      teamRooms={teamRooms}
      pendingInvites={pendingInvites}
      inviteOnly={inviteOnly}
      createRoomAction={createRoomAction}
      setIdentityAction={setRoomIdentityAction}
      addTeamMemberAction={addTeamMemberAction}
      cancelInviteAction={cancelTeamInviteAction}
      setInviteOnlyAction={isSiteAdmin ? setInviteOnlyAction : undefined}
    />
  );
}
