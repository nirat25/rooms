import type { Room, Store } from "@rooms/core";
import type { RoomSnapshotData } from "@/lib/room-view";

/** Read one room's items, authors and recent events. The caller has already authorized the read. */
export async function loadRoomSnapshot(store: Store, room: Room): Promise<RoomSnapshotData> {
  const [items, events, memberships, links] = await Promise.all([
    store.listItems(room.id),
    store.timeline({ roomId: room.id, order: "desc", limit: 100 }),
    store.listMemberships({ teamId: room.teamId }),
    store.listLinks(room.id),
  ]);
  const people = [];
  for (const m of memberships) {
    const p = await store.getPerson(m.personId);
    if (p) people.push(p);
  }
  const agents = await store.listAgents({ teamId: room.teamId });
  return { room, items, people, agents, events, links };
}
