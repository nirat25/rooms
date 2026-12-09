import { notFound } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import { Hallway, type TeamMember } from "@/components/shell/Hallway";
import { createRoomAction, loadHallway, setRoomIdentityAction } from "@/lib/shell-api";
import { loadTeamAccess } from "@/server/access";
import { addTeamMemberAction } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const hall = await loadHallway(teamSlug);
  if (!hall) notFound();
  const members: TeamMember[] = [];
  for (const m of await t.store.listMemberships({ teamId: t.team.id })) {
    const p = await t.store.getPerson(m.personId);
    if (p) members.push({ id: p.id, name: p.name, email: p.email, owner: m.role === "owner" });
  }
  return (
    <Hallway
      hall={hall}
      isOwner={canManageTeam(t.membership, t.team.id)}
      members={members}
      createRoomAction={createRoomAction}
      setIdentityAction={setRoomIdentityAction}
      addTeamMemberAction={addTeamMemberAction}
    />
  );
}
