import { notFound } from "next/navigation";
import { ConnectFlow } from "@/components/connect/ConnectFlow";
import { loadTeamAccess } from "@/server/access";
import { createTokenAction } from "@/server/actions";
import { checkConnectionAction } from "./status";

export const dynamic = "force-dynamic";

export default async function ConnectPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  // A room the person is in that allows AIs: the setup check asks the AI to post there.
  let roomSlug: string | null = null;
  for (const room of await t.store.listRooms(t.team.id)) {
    if (room.peopleOnly) continue;
    if (await t.store.isRoomMember(room.id, t.person.id)) {
      roomSlug = room.slug;
      break;
    }
  }
  return (
    <ConnectFlow
      team={t.team.slug}
      teamName={t.team.name}
      roomSlug={roomSlug}
      createAction={createTokenAction}
      checkAction={checkConnectionAction}
    />
  );
}
