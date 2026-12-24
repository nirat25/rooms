import { PLANS, planIdOf, plansEnabled, type Plan, type PlanId, type Store } from "@rooms/core";

// Which plan a team is on. Plans exist only on a hosted instance (ROOMS_PLANS); anywhere else there
// is no plan and no limit. There is no billing code: a site admin sets a team's plan by hand.

const key = (teamId: string): string => `team_plan:${teamId}`;

/** null when plans are off: nothing is limited and nothing is gated. */
export async function teamPlan(store: Store, teamId: string): Promise<Plan | null> {
  if (!plansEnabled(process.env)) return null;
  return PLANS[planIdOf(await store.getSetting(key(teamId)))];
}

/** True when plans are off, or the team is on the Team plan. Use it to gate a Team-only feature. */
export async function hasTeamFeatures(store: Store, teamId: string): Promise<boolean> {
  const plan = await teamPlan(store, teamId);
  return plan === null || plan.id === "team";
}

/** Callers check that the person is a site admin first. */
export async function setTeamPlan(store: Store, teamId: string, plan: PlanId): Promise<void> {
  await store.setSetting(key(teamId), plan);
}

/** For a team that is being deleted. */
export async function clearTeamPlan(store: Store, teamId: string): Promise<void> {
  await store.setSetting(key(teamId), "");
}
