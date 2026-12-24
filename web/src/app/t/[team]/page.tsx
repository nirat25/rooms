import { notFound } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import { Hallway, type PendingInvite, type TeamMember, type TeamRoomOption } from "@/components/shell/Hallway";
import { requestOrigin } from "@/landing/origin";
import { createRoomAction, loadHallway, setRoomIdentityAction } from "@/lib/shell-api";
import { loadTeamAccess } from "@/server/access";
import { addTeamMemberAction, cancelTeamInviteAction, setInviteOnlyAction } from "@/server/actions";
import { inCreationOrder } from "@/server/hallway-build";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const hall = await loadHallway(teamSlug);
  if (!hall) notFound();
  const isOwner = canManageTeam(t.membership, t.team.id);

  const members: TeamMember[] = [];
  for (const m of await t.store.listMemberships({ teamId: t.team.id })) {
    const p = await t.store.getPerson(m.personId);
    if (p) members.push({ id: p.id, name: p.name, email: p.email, owner: m.role === "owner" });
  }

  let teamRooms: TeamRoomOption[] = [];
  let pendingInvites: PendingInvite[] = [];
  let inviteOnly = false;
  if (isOwner) {
    const [allRooms, invites, setting, origin] = await Promise.all([
      t.store.listRooms(t.team.id),
      t.store.listTeamInvites({ teamId: t.team.id }),
      t.store.getSetting("signup_invite_only"),
      requestOrigin(),
    ]);
    const activeRooms = inCreationOrder(allRooms).filter((r) => !r.archivedAt);
    teamRooms = activeRooms.map((r) => ({ id: r.id, name: r.name }));
    const roomNamesById = new Map(activeRooms.map((r) => [r.id, r.name]));
    pendingInvites = invites.map((inv) => ({
      email: inv.email,
      roomNames: inv.roomIds.map((id) => roomNamesById.get(id)).filter((n): n is string => !!n),
      signupUrl: `${origin}/signup?email=${encodeURIComponent(inv.email)}`,
    }));
    inviteOnly = setting === "1";
  }

  return (
    <Hallway
      hall={hall}
      isOwner={isOwner}
      members={members}
      teamRooms={teamRooms}
      pendingInvites={pendingInvites}
      inviteOnly={inviteOnly}
      createRoomAction={createRoomAction}
      setIdentityAction={setRoomIdentityAction}
      addTeamMemberAction={addTeamMemberAction}
      cancelInviteAction={cancelTeamInviteAction}
      setInviteOnlyAction={setInviteOnlyAction}
    />
  );
}
