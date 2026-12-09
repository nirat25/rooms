import { notFound } from "next/navigation";
import { ConnectFlow, type RoomChoice } from "@/components/connect/ConnectFlow";
import { mcpAddress } from "@/server/oauth-public";
import { loadTeamAccess } from "@/server/access";
import { createReadLinkAction, createTokenAction } from "@/server/actions";
import { checkConnectionAction, roomBriefAction } from "./status";

export const dynamic = "force-dynamic";

export default async function ConnectPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  // Rooms this person is in and that are still open. People-only rooms have no read link and no brief for an AI.
  const rooms: RoomChoice[] = [];
  for (const room of await t.store.listRooms(t.team.id)) {
    if (room.archivedAt || room.peopleOnly) continue;
    if (await t.store.isRoomMember(room.id, t.person.id)) rooms.push({ slug: room.slug, name: room.name });
  }
  return (
    <ConnectFlow
      team={t.team.slug}
      teamName={t.team.name}
      address={mcpAddress(process.env.NEXTAUTH_URL || "http://localhost:3000")}
      openedAt={new Date().toISOString()}
      rooms={rooms}
      createAction={createTokenAction}
      readLinkAction={createReadLinkAction}
      checkAction={checkConnectionAction}
      briefAction={roomBriefAction}
    />
  );
}
