import { requirePerson } from "./access";
import { getStore } from "./store";
import { buildDecisions, buildMessages, buildTasks } from "./views-build";
import type { DecisionsData, MessagesData, MessagesQuery, TasksData } from "./view-types";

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
