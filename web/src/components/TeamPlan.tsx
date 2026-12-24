"use client";

import Link from "next/link";
import { usageLine, type PlanUsage } from "@/lib/plan-usage";
import { useHydrated } from "@/lib/use-hydrated";
import { setTeamPlanAction } from "@/server/plan-actions";
import { SubmitButton } from "@/ui";

const CHOICES = [
  { id: "free", label: "Free" },
  { id: "team", label: "Team" },
] as const;

/** In team settings, only where plans are on: what the team uses. A site admin also picks the plan. */
export function TeamPlan({ team, usage, canChange }: { team: string; usage: PlanUsage; canChange: boolean }) {
  const hydrated = useHydrated();
  return (
    <section className="st-sec" aria-label="Plan">
      <h2>Plan</h2>
      <p>
        {usageLine(usage)}.{" "}
        <Link href="/pricing" className="rc-link">
          See plans
        </Link>
      </p>
      {canChange ? (
        <form action={setTeamPlanAction} className="st-acts">
          <input type="hidden" name="team" value={team} />
          <span className="rc-label">Set plan</span>
          {CHOICES.map((c) => (
            <SubmitButton key={c.id} tone="quiet" name="plan" value={c.id} aria-pressed={usage.id === c.id} disabled={!hydrated || usage.id === c.id}>
              {c.label}
            </SubmitButton>
          ))}
        </form>
      ) : null}
    </section>
  );
}
