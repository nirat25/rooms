import { limitProblem, type Store } from "@rooms/core";
import type { PlanUsage } from "@/lib/plan-usage";
import { teamPlan } from "./plan";

// The plan limits, one check per way of getting bigger. Every check is null when plans are off.

const peopleCount = async (store: Store, teamId: string) => (await store.listMemberships({ teamId })).length;
const roomCount = async (store: Store, teamId: string) => (await store.listRooms(teamId)).filter((r) => !r.archivedAt).length;

/** Before making a room. */
export async function roomLimitProblem(store: Store, teamId: string): Promise<string | null> {
  const plan = await teamPlan(store, teamId);
  return plan && limitProblem(plan.id, "rooms", await roomCount(store, teamId));
}

/**
 * Before making invite links: members and pending invites each hold a place. A member, or an email that
 * already has a pending invite (a lost link made again), takes no new place.
 */
export async function inviteLimitProblem(store: Store, teamId: string, emails: readonly string[]): Promise<string | null> {
  const plan = await teamPlan(store, teamId);
  if (!plan) return null;
  const pending = await store.listTeamInvites({ teamId });
  let added = 0;
  for (const email of emails) {
    if (pending.some((i) => i.email === email)) continue;
    const person = await store.getPersonByEmail(email);
    if (person && (await store.getMembership(teamId, person.id))) continue;
    added++;
  }
  if (added === 0) return null;
  return limitProblem(plan.id, "people", (await peopleCount(store, teamId)) + pending.length + added - 1);
}

/** Before a person joins. Someone already in the team takes no new place. */
export async function joinLimitProblem(store: Store, teamId: string, personId?: string): Promise<string | null> {
  const plan = await teamPlan(store, teamId);
  if (!plan || (personId && (await store.getMembership(teamId, personId)))) return null;
  return limitProblem(plan.id, "people", await peopleCount(store, teamId));
}

/** null when plans are off: the team menu then shows nothing. */
export async function planUsage(store: Store, teamId: string): Promise<PlanUsage | null> {
  const plan = await teamPlan(store, teamId);
  if (!plan) return null;
  return {
    id: plan.id,
    name: plan.name,
    people: await peopleCount(store, teamId),
    peopleLimit: plan.people,
    rooms: await roomCount(store, teamId),
    roomLimit: plan.rooms,
  };
}
