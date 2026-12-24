/** Account lifecycle: ended sessions, a leaver's read links, account deletion. Server only. */
import { DELETED_ACTOR, removeTeamMember, revokeAgent, revokeReadLink, type Person, type Store, type Team } from "@rooms/core";
import { audit } from "./audit";
import { setRoomWebhook } from "./notify";
import { clearTeamPlan } from "./plan";

const changedKey = (personId: string): string => `pw_changed:${personId}`;

/**
 * Ends every web session of this person that signed in before `at`. AI connections (agent tokens,
 * OAuth grants) are separate credentials and are deliberately not affected by a password change.
 */
export const endSessions = (store: Store, personId: string, at = new Date()): Promise<void> =>
  store.setSetting(changedKey(personId), at.toISOString());

/** True when a session that signed in at `signedInAt` (ms) is older than the last password change. */
export async function sessionEnded(store: Store, personId: string, signedInAt: number | undefined): Promise<boolean> {
  const changed = await store.getSetting(changedKey(personId));
  return !!changed && (signedInAt ?? 0) < Date.parse(changed);
}

/** Revokes the read links this person made in the team's rooms. */
export async function revokeReadLinksBy(store: Store, teamId: string, personId: string, at: string): Promise<void> {
  for (const room of await store.listRooms(teamId)) {
    for (const link of await store.listReadLinks(room.id)) {
      if (link.createdByPersonId === personId && !link.revokedAt) await store.putReadLink(revokeReadLink(link, at));
    }
  }
}

/** Deletes a team. Webhook addresses and the plan are settings, which the store's delete does not reach, so they go first. */
export async function deleteTeamAndWebhooks(store: Store, teamId: string): Promise<void> {
  for (const room of await store.listRooms(teamId)) await setRoomWebhook(store, room.id, "");
  await clearTeamPlan(store, teamId);
  await store.deleteTeam(teamId);
}

const DELETED_DOMAIN = "@deleted.invalid";
export const isDeletedAccount = (person: Pick<Person, "email">): boolean => person.email.endsWith(DELETED_DOMAIN);

/**
 * Deletes the account. Refused, with nothing changed, while the person is the only owner of a team that
 * has other members. Teams where they are the only member are deleted. The person record stays,
 * anonymised, so work they wrote keeps a neutral author. Returns the refusal, or null when done.
 */
export async function deleteAccount(store: Store, person: Person, at = new Date()): Promise<string | null> {
  const alone: Team[] = [];
  const shared: Team[] = [];
  for (const mine of await store.listMemberships({ personId: person.id })) {
    const team = await store.getTeam(mine.teamId);
    if (!team) continue;
    const others = (await store.listMemberships({ teamId: team.id })).filter((m) => m.personId !== person.id);
    if (!others.length) alone.push(team);
    else if (mine.role === "owner" && !others.some((m) => m.role === "owner")) {
      return `You are the only owner of ${team.name}. Delete the team or remove the others first.`;
    } else shared.push(team);
  }
  const iso = at.toISOString();
  for (const team of alone) await deleteTeamAndWebhooks(store, team.id);
  for (const team of shared) {
    await revokeReadLinksBy(store, team.id, person.id, iso);
    const left = await removeTeamMember(store, { teamId: team.id, personId: person.id, at: iso });
    if (!left.ok) return `Could not leave ${team.name}. Try again.`;
    await audit(store, team.id, { id: person.id, name: DELETED_ACTOR }, "member.left");
  }
  // Also connections of teams left earlier; their names for this person's machines go too.
  for (const agent of await store.listAgents({ personId: person.id })) {
    await store.putAgent({ ...(agent.revokedAt ? agent : revokeAgent(agent, iso)), machine: "removed", label: "removed" });
  }
  for (const grant of await store.listOAuthGrants({ personId: person.id })) {
    if (!grant.revokedAt) await store.putOAuthGrant({ ...grant, revokedAt: iso });
  }
  for (const invite of await store.listTeamInvites({ email: person.email })) {
    await store.deleteTeamInvite(invite.teamId, invite.email);
  }
  // Their name and email leave every team's admin log while the email is still known.
  await store.scrubAudit(person.id, person.email);
  // From here the account is dead even if a later write fails: a deleted account has no session and no sign-in.
  await store.putPerson({ id: person.id, name: DELETED_ACTOR, email: `deleted-${person.id}${DELETED_DOMAIN}` });
  await store.setPasswordHash(person.id, ""); // an empty hash never signs in
  await endSessions(store, person.id); // now, not `at`: a sign-in made during the delete ends too
  return null;
}
