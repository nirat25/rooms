"use server";

// "Since you were last here". The read cursor is private to its reader: it is never returned, rendered or logged.
// Arguments travel in FormData because the dev server logs plain action arguments.

import { revalidatePath } from "next/cache";
import { loadRoomAccess } from "./access";

/** The signed-in member, their stored cursor, and the sent seq held between that cursor and the newest event. */
async function target(form: FormData) {
  const access = await loadRoomAccess(String(form.get("team")), String(form.get("room")));
  const sent = Math.floor(Number(form.get("seq")));
  if (!access || !Number.isFinite(sent)) return null;
  const { store, person, room } = access;
  const [latest, stored] = await Promise.all([
    store.timeline({ roomId: room.id, order: "desc", limit: 1 }),
    store.getReadCursor(room.id, person.id),
  ]);
  const seq = Math.max(stored ?? 0, Math.min(sent, latest[0]?.seq ?? 0));
  return { stored, save: () => store.setReadCursor(room.id, person.id, seq), path: `/t/${access.team.slug}/r/${room.slug}` };
}

/** First visit only: start counting from here. Does nothing once a cursor exists. */
export async function startSinceAction(form: FormData): Promise<void> {
  const t = await target(form);
  if (t && t.stored === null) await t.save();
}

export async function markSinceSeenAction(form: FormData): Promise<void> {
  const t = await target(form);
  if (!t) return;
  await t.save();
  revalidatePath(t.path);
}
