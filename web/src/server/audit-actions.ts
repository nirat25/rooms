"use server";

import { notFound } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import type { AuditLine } from "@/lib/audit-line";
import { loadTeamAccess } from "./access";
import { hasTeamFeatures } from "./plan";

export type AdminLogState = { gated: true } | { gated: false; lines: (AuditLine & { id: string })[] };

/** The newest 50 lines of a team's admin log, for team owners only. */
export async function adminLogAction(team: string): Promise<AdminLogState> {
  const t = await loadTeamAccess(String(team));
  if (!t || !canManageTeam(t.membership, t.team.id)) notFound();
  if (!(await hasTeamFeatures(t.store, t.team.id))) return { gated: true };
  const events = await t.store.listAudit(t.team.id);
  return { gated: false, lines: events.map(({ id, at, actorName, action, detail }) => ({ id, at, actorName, action, detail })) };
}
