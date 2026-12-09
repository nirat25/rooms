"use server";

import { notFound } from "next/navigation";
import { VENDOR_LABELS, isVendor } from "@/lib/mcp-config";
import { loadTeamAccess } from "@/server/access";

export interface ConnectionStatus {
  connected: boolean;
  /** "Claude Code on Maya's MacBook" once connected. */
  who?: string;
}

/**
 * One-time setup check. Core does not record when a token was last used, and a read leaves no
 * trace, so "connected" means: this person's newest active token for that AI and machine has
 * signed an item in a room of this team. The page asks the AI to post a hello to make that happen.
 * Nothing here is shown anywhere else; it is not presence.
 */
export async function checkConnectionAction(teamSlug: string, vendor: string, machine: string): Promise<ConnectionStatus> {
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  if (!isVendor(vendor)) return { connected: false };
  const agents = (await t.store.listAgents({ personId: t.person.id, teamId: t.team.id }))
    .filter((a) => a.vendor === vendor && a.machine === machine && !a.revokedAt)
    .sort((a, b) => (a.id < b.id ? 1 : -1));
  const agent = agents[0];
  if (!agent) return { connected: false };
  for (const room of await t.store.listRooms(t.team.id)) {
    if (!(await t.store.isRoomMember(room.id, t.person.id))) continue;
    const items = await t.store.listItems(room.id);
    if (items.some((i) => i.author.agentId === agent.id)) {
      return { connected: true, who: `${VENDOR_LABELS[vendor]} on ${machine}` };
    }
  }
  return { connected: false };
}
