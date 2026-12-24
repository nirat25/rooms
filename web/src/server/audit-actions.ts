"use server";

import { notFound } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import type { AuditLine } from "@/lib/audit-line";
import { loadTeamAccess } from "./access";
import { isDeletedAccount } from "./account";
import { hasTeamFeatures } from "./plan";

export type AdminLogState = { gated: true } | { gated: false; lines: (AuditLine & { id: string })[] };

/** The newest 50 lines of a team's admin log, for team owners only. */
export async function adminLogAction(team: string): Promise<AdminLogState> {
  const t = await loadTeamAccess(String(team));
  if (!t || !canManageTeam(t.membership, t.team.id)) notFound();
  if (!(await hasTeamFeatures(t.store, t.team.id))) return { gated: true };
  const events = await t.store.listAudit(t.team.id);
  const lines = [];
  for (const { id, at, actorName, action, detail } of events) {
    const { personId, roomId, ...shown } = detail;
    if (personId) {
      const p = await t.store.getPerson(personId);
      if (p && !isDeletedAccount(p)) shown.person = `${p.name} (${p.email})`;
    }
    // A room's name is for its members only, owners included.
    if (roomId && (await t.store.isRoomMember(roomId, t.person.id))) {
      const room = await t.store.getRoom(roomId);
      if (room) shown.room = room.name;
    }
    lines.push({ id, at, actorName, action, detail: shown });
  }
  return { gated: false, lines };
}
