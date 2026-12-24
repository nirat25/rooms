"use client";

import Link from "next/link";
import { usageLine, type PlanUsage } from "@/lib/plan-usage";
import { useHydrated } from "@/lib/use-hydrated";
import { setTeamPlanAction } from "@/server/plan-actions";
import { quietButtonClass } from "./ui";

const CHOICES = [
  { id: "free", label: "Free" },
  { id: "team", label: "Team" },
] as const;

/** In the team menu, only where plans are on: what the team uses. A site admin also picks the plan. */
export function TeamPlan({ team, usage, canChange }: { team: string; usage: PlanUsage; canChange: boolean }) {
  const hydrated = useHydrated();
  return (
    <section className="space-y-2" aria-label="Plan">
      <p className="rs-links1">
        {usageLine(usage)}. <Link href="/pricing">See plans</Link>
      </p>
      {canChange ? (
        <form action={setTeamPlanAction} className="flex w-full flex-wrap items-center gap-2">
          <input type="hidden" name="team" value={team} />
          <span className="rs-label">Set plan</span>
          {CHOICES.map((c) => (
            <button
              key={c.id}
              type="submit"
              name="plan"
              value={c.id}
              aria-pressed={usage.id === c.id}
              disabled={!hydrated || usage.id === c.id}
              className={quietButtonClass}
            >
              {c.label}
            </button>
          ))}
        </form>
      ) : null}
    </section>
  );
}
