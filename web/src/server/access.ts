import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authorizeRoom, type Membership, type Person, type Room, type Store, type Team } from "@rooms/core";
import { isDeletedAccount, sessionEnded } from "./account";
import { authOptions } from "./auth/options";
import { getStore } from "./store";

/**
 * The signed-in person, or null. A session whose person no longer exists, or that is older than the last
 * password change, counts as signed out. This is the only place that reads the web session.
 */
export async function currentPerson(): Promise<Person | null> {
  const session = (await getServerSession(authOptions)) as { personId?: string; signedInAt?: number } | null;
  if (!session?.personId) return null;
  const store = await getStore();
  if (await sessionEnded(store, session.personId, session.signedInAt)) return null;
  const person = await store.getPerson(session.personId);
  return person && !isDeletedAccount(person) ? person : null;
}

export async function requirePerson(): Promise<Person> {
  const person = await currentPerson();
  if (!person) redirect("/signin");
  return person;
}

export interface TeamAccess {
  store: Store;
  person: Person;
  team: Team;
  membership: Membership;
}

/** Team access for a signed-in person. Null when the team is missing or the person is not in it (callers show "not found"). */
export async function loadTeamAccess(teamSlug: string): Promise<TeamAccess | null> {
  const person = await requirePerson();
  const store = await getStore();
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return null;
  const membership = await store.getMembership(team.id, person.id);
  return membership ? { store, person, team, membership } : null;
}

export interface RoomAccess extends TeamAccess {
  room: Room;
}

/** Room access via core `authorizeRoom` (team member AND room member). */
export async function loadRoomAccess(
  teamSlug: string,
  roomSlug: string,
  action: "read" | "write" = "read",
): Promise<RoomAccess | null> {
  const t = await loadTeamAccess(teamSlug);
  if (!t) return null;
  const room = await t.store.getRoomBySlug(t.team.id, roomSlug);
  if (!room) return null;
  const grant = await authorizeRoom(t.store, { type: "person", personId: t.person.id }, room.id, action);
  return grant.ok ? { ...t, room } : null;
}
