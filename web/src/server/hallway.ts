import { requirePerson } from "./access";
import { buildHallway, buildRoomShell } from "./hallway-build";
import { getStore } from "./store";
import type { Hallway, RoomShell } from "./shell-types";

/** The team's hallway for the signed-in person: the rooms they may see. Null for an unknown team or a non-member. */
export async function loadHallway(teamSlug: string): Promise<Hallway | null> {
  const person = await requirePerson();
  return buildHallway(await getStore(), teamSlug, person);
}

/** One room with its shell data. Null unless the signed-in person is in the team and the room. */
export async function loadRoomShell(teamSlug: string, roomSlug: string): Promise<RoomShell | null> {
  const person = await requirePerson();
  return buildRoomShell(await getStore(), teamSlug, roomSlug, person);
}
