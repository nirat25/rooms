"use server";

import { redirect } from "next/navigation";
import { requirePerson } from "@/server/access";
import { acceptInvite, matchInvite } from "@/server/invites";
import { getStore } from "@/server/store";

/** The "Join" button. Joining changes membership, so it only ever happens on this POST. */
export async function joinTeamAction(fd: FormData): Promise<void> {
  const person = await requirePerson();
  const secret = String(fd.get("token") ?? "");
  const store = await getStore();
  // Only invites made for the signed-in account's email are looked at.
  const invite = await matchInvite(await store.listTeamInvites({ email: person.email }), secret);
  const team = invite ? await store.getTeam(invite.teamId) : undefined;
  // No match: the page says why.
  if (!invite || !team) redirect(`/invite?token=${encodeURIComponent(secret)}`);
  await acceptInvite(store, invite, person.id);
  redirect(`/t/${team.slug}`);
}
