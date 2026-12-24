import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { RoomShell } from "@/components/shell/RoomShell";
import { SinceStrip } from "@/components/shell/SinceStrip";
import { DecisionsView } from "@/components/views/DecisionsView";
import { MessagesView } from "@/components/views/MessagesView";
import { TasksView } from "@/components/views/TasksView";
import { setPeopleOnlyAction } from "@/lib/shell-api";
import { addRoomMemberAction, revokeReadLinkAction } from "@/server/actions";
import { loadRoomPage } from "@/server/views";

export const dynamic = "force-dynamic";

export default async function RoomPage({ params }: { params: Promise<{ team: string; room: string }> }) {
  const { team: teamSlug, room: roomSlug } = await params;
  const page = await loadRoomPage(teamSlug, roomSlug);
  if (!page) notFound();

  return (
    <>
      <AutoRefresh team={teamSlug} room={roomSlug} initialRev={page.rev} />
      <RoomShell
        shell={page.shell}
        strip={page.since ? <SinceStrip team={teamSlug} room={roomSlug} since={page.since} /> : null}
        views={{
          decisions: <DecisionsView data={page.decisions} />,
          tasks: <TasksView data={page.tasks} />,
          messages: <MessagesView data={page.messages} />,
        }}
        addMemberAction={addRoomMemberAction}
        peopleOnlyAction={setPeopleOnlyAction}
        revokeReadLinkAction={revokeReadLinkAction}
      />
    </>
  );
}
