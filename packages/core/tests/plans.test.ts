import { describe, expect, it } from "vitest";
import { PLANS, limitProblem, planIdOf, plansEnabled } from "../src/index";

describe("plans", () => {
  it("is off unless ROOMS_PLANS is 1 or true", () => {
    for (const on of ["1", "true"]) expect(plansEnabled({ ROOMS_PLANS: on })).toBe(true);
    for (const off of [undefined, "", "0", "false", "yes", "TRUE"]) expect(plansEnabled({ ROOMS_PLANS: off })).toBe(false);
  });

  it("reads only the exact string team as the Team plan", () => {
    expect(planIdOf("team")).toBe("team");
    for (const v of [null, undefined, "", "Team", " team", "free", "pro"]) expect(planIdOf(v)).toBe("free");
  });

  it("limits people and rooms, never AIs", () => {
    expect(PLANS.free).toMatchObject({ people: 5, rooms: 3 });
    expect(PLANS.team).toMatchObject({ people: 50, rooms: null });
    for (const plan of Object.values(PLANS)) {
      expect(Object.keys(plan).sort()).toEqual(["features", "id", "name", "people", "rooms"]);
      expect(plan.features.length).toBeGreaterThanOrEqual(3);
      expect(plan.features.length).toBeLessThanOrEqual(5);
    }
  });

  it("allows one more below the limit and refuses at or above it", () => {
    expect(limitProblem("free", "people", 4)).toBeNull();
    expect(limitProblem("free", "people", 5)).toBe("The Free plan holds 5 people. Move to the Team plan to add more.");
    expect(limitProblem("free", "people", 9)).not.toBeNull();
    expect(limitProblem("free", "rooms", 2)).toBeNull();
    expect(limitProblem("free", "rooms", 3)).toBe("The Free plan holds 3 rooms. Move to the Team plan to add more.");
    expect(limitProblem("team", "people", 49)).toBeNull();
    expect(limitProblem("team", "people", 50)).toBe("The Team plan holds 50 people.");
    expect(limitProblem("team", "rooms", 10_000)).toBeNull();
  });
});
