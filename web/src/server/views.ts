import { buildBrief, type Room, type Store } from "@rooms/core";
import type { SinceData } from "@/components/shell/SinceStrip";
import { requirePerson } from "./access";
import { buildRoomShell } from "./hallway-build";
import { loadRoomSnapshot } from "./room-data";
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
  /** The viewer's own "since you were last here". Read from their private cursor; never writes it. */
  since: SinceData | null;
}

async function loadSince(store: Store, room: Room, personId: string): Promise<SinceData | null> {
  const cursorSeq = await store.getReadCursor(room.id, personId);
  if (cursorSeq === null) {
    const latest = await store.timeline({ roomId: room.id, order: "desc", limit: 1 });
    return { firstVisit: true, seq: latest[0]?.seq ?? 0, total: 0, lines: [] };
  }
  // Newest first so that a long absence still shows the latest changes (as `room_brief` does).
  const unseen = await store.timeline({ roomId: room.id, afterSeq: cursorSeq, limit: 200, order: "desc" });
  if (!unseen[0]) return null;
  const seq = unseen[0].seq;
  const snap = await loadRoomSnapshot(store, room);
  const { brief } = buildBrief({ ...snap, links: snap.links ?? [] }, { personId }, { since: { cursorSeq, events: unseen.reverse() } });
  const since = brief.sinceLastVisit;
  return since?.total ? { firstVisit: false, seq, total: since.total, lines: since.lines } : null;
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
  const team = await store.getTeamBySlug(teamSlug);
  const room = team && (await store.getRoomBySlug(team.id, roomSlug));
  const since = room ? await loadSince(store, room, person.id) : null;
  return { shell, decisions: views.decisions, tasks: views.tasks, messages: views.messages, rev, since };
}
