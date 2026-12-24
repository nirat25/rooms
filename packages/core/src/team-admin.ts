/** Team administration that spans several records. Store-backed; Web APIs only. */
import { err, ok, type Result } from "./result";
import type { Store } from "./store";
import { revokeAgent } from "./tokens";

/**
 * Remove a person from a team: their room memberships, their agents, their OAuth sign-ins and
 * the team membership. Their items stay (history is never rewritten). Refuses to remove the last
 * owner. The membership goes last, so a run that stopped half way can be repeated.
 * The caller has already checked who may do this.
 */
export async function removeTeamMember(
  store: Store,
  { teamId, personId, at }: { teamId: string; personId: string; at: string },
): Promise<Result<void>> {
  const members = await store.listMemberships({ teamId });
  const target = members.find((m) => m.personId === personId);
  if (!target) return err("not_found", "That person is not in this team.");
  if (target.role === "owner" && !members.some((m) => m.role === "owner" && m.personId !== personId)) {
    return err("forbidden", "This is the last owner of the team. A team needs at least one owner.");
  }
  for (const agent of await store.listAgents({ personId, teamId })) {
    if (!agent.revokedAt) await store.putAgent(revokeAgent(agent, at));
  }
  // The revoked agent already stops these tokens; revoking the grant keeps it so if they are added again.
  for (const grant of await store.listOAuthGrants({ personId, teamId })) {
    if (!grant.revokedAt) await store.putOAuthGrant({ ...grant, revokedAt: at });
  }
  for (const room of await store.listRooms(teamId)) await store.removeRoomMember(room.id, personId);
  await store.removeMembership(teamId, personId);
  return ok(undefined);
}
