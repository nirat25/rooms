/**
 * Plans for Rooms as a hosted service. Pure data and pure functions. All of it is off unless
 * ROOMS_PLANS is set; a self-hosted instance has no plans and no limits.
 *
 * A plan limits people and rooms only. AIs are never counted, limited or priced:
 * every AI is equal, and a person's AIs are free.
 */
export type PlanId = "free" | "team";

export type LimitKind = "people" | "rooms";

export interface Plan {
  id: PlanId;
  name: string;
  people: number;
  /** null: no limit. */
  rooms: number | null;
  features: readonly string[];
}

export const PLANS: Readonly<Record<PlanId, Plan>> = {
  free: {
    id: "free",
    name: "Free",
    people: 5,
    rooms: 3,
    features: [
      "Up to 5 people",
      "Up to 3 rooms",
      "As many AIs as you like",
      "Tasks, evidence and decisions",
      "Export or delete your data at any time",
    ],
  },
  team: {
    id: "team",
    name: "Team",
    people: 50,
    rooms: null,
    features: [
      "Up to 50 people",
      "No limit on rooms",
      "Decisions and a daily note in your team chat",
      "A log of admin actions",
      "Everything in Free",
    ],
  },
};

export function plansEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.ROOMS_PLANS === "1" || env.ROOMS_PLANS === "true";
}

/** Anything but the exact string "team" is the free plan. */
export function planIdOf(value: string | null | undefined): PlanId {
  return value === "team" ? "team" : "free";
}

/** null when one more fits beside `currentCount`; otherwise a sentence to show the person. */
export function limitProblem(plan: PlanId, kind: LimitKind, currentCount: number): string | null {
  const { name, [kind]: limit } = PLANS[plan];
  if (limit === null || currentCount < limit) return null;
  const more = plan === "free" ? ` Move to the ${PLANS.team.name} plan to add more.` : "";
  return `The ${name} plan holds ${limit} ${kind}.${more}`;
}
