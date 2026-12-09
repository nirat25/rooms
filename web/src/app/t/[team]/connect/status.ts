"use server";

import { notFound } from "next/navigation";
import { buildBrief } from "@rooms/core";
import { agentMeta, agentName } from "@/lib/mcp-config";
import { loadRoomAccess, loadTeamAccess } from "@/server/access";
import { loadRoomSnapshot } from "@/server/room-data";

export interface ConnectionStatus {
  connected: boolean;
  /** "ChatGPT" or "Claude Code on Maya's MacBook" once connected. */
  who?: string;
}

/**
 * Has this person connected a new AI since the page opened (`since`, an ISO time from the server)?
 * Looks at this person's own agents in this team, from either source (token or sign-in).
 * Shown only here, once; it is not presence.
 */
export async function checkConnectionAction(teamSlug: string, since: string): Promise<ConnectionStatus> {
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const agents = (await t.store.listAgents({ personId: t.person.id, teamId: t.team.id }))
    .filter((a) => !a.revokedAt)
    .filter((a) => {
      const created = agentMeta(a).createdAt;
      return created !== null && created > since;
    })
    .sort((a, b) => (a.id < b.id ? 1 : -1));
  const agent = agents[0];
  if (!agent) return { connected: false };
  return { connected: true, who: agentName(agent) };
}

export interface BriefResponse {
  text?: string;
  error?: string;
}

/** A plain-text brief of one room for the person to paste into any chat. People-only rooms are not offered. */
export async function roomBriefAction(teamSlug: string, roomSlug: string): Promise<BriefResponse> {
  const r = await loadRoomAccess(teamSlug, roomSlug, "read");
  if (!r) notFound();
  if (r.room.peopleOnly) return { error: "This room is people-only, so it has no brief for an AI." };
  const [snap, links] = await Promise.all([loadRoomSnapshot(r.store, r.room), r.store.listLinks(r.room.id)]);
  const { markdown } = buildBrief(
    { room: r.room, items: snap.items, links, people: snap.people, agents: snap.agents, events: snap.events.slice(0, 10) },
    { personId: r.person.id },
    { now: new Date().toISOString() },
  );
  const intro = `This is a brief of the room "${r.room.name}" from Rooms. Use it as context for my next question.`;
  return { text: `${intro}\n\n${markdown}` };
}
