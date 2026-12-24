"use server";

import { notFound, redirect } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import { loadTeamAccess } from "./access";
import { setRoomWebhook } from "./notify";
import { clearTeamPlan } from "./plan";

export type DeleteTeamState = { error?: string };

/** An owner deletes the team and all it holds. The typed name is checked here, not only in the form. */
export async function deleteTeamAction(_prev: DeleteTeamState, fd: FormData): Promise<DeleteTeamState> {
  const t = await loadTeamAccess(String(fd.get("team") ?? ""));
  if (!t || !canManageTeam(t.membership, t.team.id)) notFound();
  if (String(fd.get("confirm") ?? "") !== t.team.name) return { error: "Type the team name exactly to delete it." };
  // Webhook addresses are settings, which the store's delete does not reach. Clear them while the rooms still exist.
  for (const room of await t.store.listRooms(t.team.id)) await setRoomWebhook(t.store, room.id, "");
  await clearTeamPlan(t.store, t.team.id);
  await t.store.deleteTeam(t.team.id);
  redirect("/");
}
