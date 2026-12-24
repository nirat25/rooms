import { requirePerson } from "./access";
import { buildRoomShell } from "./hallway-build";
import { computeRoomRev } from "./room-rev";
import type { RoomShell } from "./shell-types";
import { getStore } from "./store";
import { buildDecisions, buildMessages, buildRoomViews, buildTasks } from "./views-build";
import type { DecisionsData, MessagesData, MessagesQuery, TasksData } from "./view-types";

export interface RoomPageData {
  shell: RoomShell;
  decisions: DecisionsData;
  tasks: TasksData;
  messages: MessagesData;
  rev: string;
}

/** Decisions of a room for the signed-in person. Null unless they are in the team and the room. */
export async function loadDecisions(teamSlug: string, roomSlug: string): Promise<DecisionsData | null> {
  const person = await requirePerson();
  return buildDecisions(await getStore(), teamSlug, roomSlug, person);
}

/** Tasks of a room for the signed-in person. Null unless they are in the team and the room. */
export async function loadTasks(teamSlug: string, roomSlug: string): Promise<TasksData | null> {
  const person = await requirePerson();
  return buildTasks(await getStore(), teamSlug, roomSlug, person);
}

/** One page of a room's messages for the signed-in person. Null unless they are in the team and the room. */
export async function loadMessages(teamSlug: string, roomSlug: string, query: MessagesQuery = {}): Promise<MessagesData | null> {
  const person = await requirePerson();
  return buildMessages(await getStore(), teamSlug, roomSlug, person, query);
}

/** Load the entire room page (shell, all three views, and revision) with one auth check and one openRoom context. */
export async function loadRoomPage(teamSlug: string, roomSlug: string): Promise<RoomPageData | null> {
  const person = await requirePerson();
  const store = await getStore();
  // Read the revision first: a write that lands while the views load then differs from it, so the page refreshes again.
  const rev = await computeRoomRev(store, teamSlug, roomSlug, person);
  if (!rev) return null;
  const [shell, views] = await Promise.all([
    buildRoomShell(store, teamSlug, roomSlug, person),
    buildRoomViews(store, teamSlug, roomSlug, person),
  ]);
  if (!shell || !views) return null;
  return { shell, decisions: views.decisions, tasks: views.tasks, messages: views.messages, rev };
}
