"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { inEmailList, plansEnabled } from "@rooms/core";
import { loadTeamAccess } from "./access";
import { audit } from "./audit";
import { setTeamPlan } from "./plan";

/** A site admin sets a team's plan by hand: there is no billing code. */
export async function setTeamPlanAction(fd: FormData): Promise<void> {
  const t = await loadTeamAccess(String(fd.get("team") ?? ""));
  if (!t || !plansEnabled(process.env) || !inEmailList(process.env.ROOMS_ADMIN_EMAILS, t.person.email)) notFound();
  const plan = String(fd.get("plan") ?? "");
  if (plan !== "free" && plan !== "team") return;
  await setTeamPlan(t.store, t.team.id, plan);
  await audit(t.store, t.team.id, t.person, "plan.set", { plan: plan === "team" ? "Team" : "Free" });
  revalidatePath(`/t/${t.team.slug}`, "layout");
}
