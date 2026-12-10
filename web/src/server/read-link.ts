import { authenticateReadLinkToken, isPeopleOnly } from "@rooms/core";
import { buildRoomView, type RoomView } from "@/lib/room-view";
import { loadRoomSnapshot } from "./room-data";
import { getStore } from "./store";
import { isPublicSite } from "@/lib/site";
import { DEMO_TOKEN, ensureDemoRoomOnce } from "./demo";

/**
 * Resolve a read-link token to a view of its room. Null for an unknown or
 * revoked token (callers answer 404). The token is the only credential: it
 * reaches exactly one room and nothing else.
 */
export async function loadReadLinkView(token: string): Promise<RoomView | null> {
  const store = await getStore();
  if (token === DEMO_TOKEN) {
    // The demo room exists only on the public site. Elsewhere "demo" is an unknown token.
    if (!isPublicSite()) return null;
    await ensureDemoRoomOnce(store);
  }
  const auth = await authenticateReadLinkToken(store, token);
  if (!auth.ok) return null;
  const room = await store.getRoom(auth.value.roomId);
  // A people-only room has no read link: an older link answers like an unknown one.
  if (!room || isPeopleOnly(room)) return null;
  return buildRoomView(await loadRoomSnapshot(store, room));
}
