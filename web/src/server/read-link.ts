import { authenticateReadLinkToken } from "@rooms/core";
import { buildRoomView, type RoomView } from "@/lib/room-view";
import { loadRoomSnapshot } from "./room-data";
import { getStore } from "./store";

/**
 * Resolve a read-link token to a view of its room. Null for an unknown or
 * revoked token (callers answer 404). The token is the only credential: it
 * reaches exactly one room and nothing else.
 */
export async function loadReadLinkView(token: string): Promise<RoomView | null> {
  const store = await getStore();
  const auth = await authenticateReadLinkToken(store, token);
  if (!auth.ok) return null;
  const room = await store.getRoom(auth.value.roomId);
  if (!room) return null;
  return buildRoomView(await loadRoomSnapshot(store, room));
}
