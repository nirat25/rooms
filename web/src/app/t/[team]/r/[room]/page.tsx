import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { RoomShell } from "@/components/shell/RoomShell";
import { DecisionsView } from "@/components/views/DecisionsView";
import { MessagesView } from "@/components/views/MessagesView";
import { TasksView } from "@/components/views/TasksView";
import { buildRoomView } from "@/lib/room-view";
import { loadRoomShell, setPeopleOnlyAction } from "@/lib/shell-api";
import { loadRoomAccess } from "@/server/access";
import { addRoomMemberAction, revokeReadLinkAction } from "@/server/actions";
import { loadDecisions } from "@/server/views";
import { loadRoomSnapshot } from "@/server/room-data";
import { loadTasks } from "@/server/views";

export const dynamic = "force-dynamic";

export default async function RoomPage({ params }: { params: Promise<{ team: string; room: string }> }) {
  const { team: teamSlug, room: roomSlug } = await params;
  const r = await loadRoomAccess(teamSlug, roomSlug, "read");
  if (!r) notFound();
  const shell = await loadRoomShell(teamSlug, roomSlug);
  if (!shell) notFound();
  const tasks = await loadTasks(teamSlug, roomSlug);
  if (!tasks) notFound();
  const decisions = await loadDecisions(teamSlug, roomSlug);
  const view = buildRoomView(await loadRoomSnapshot(r.store, r.room));

  return (
    <>
      <AutoRefresh />
      <RoomShell
        shell={shell}
        views={{
          decisions: <DecisionsView data={decisions} />,
          tasks: <TasksView data={tasks} />,
          messages: <MessagesView view={view} />,
        }}
        addMemberAction={addRoomMemberAction}
        peopleOnlyAction={setPeopleOnlyAction}
        revokeReadLinkAction={revokeReadLinkAction}
      />
    </>
  );
}
