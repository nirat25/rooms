"use server";

import { notFound, redirect } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import { loadTeamAccess } from "./access";
import { deleteTeamAndWebhooks } from "./account";

export type DeleteTeamState = { error?: string };

/** An owner deletes the team and all it holds. The typed name is checked here, not only in the form. */
export async function deleteTeamAction(_prev: DeleteTeamState, fd: FormData): Promise<DeleteTeamState> {
  const t = await loadTeamAccess(String(fd.get("team") ?? ""));
  if (!t || !canManageTeam(t.membership, t.team.id)) notFound();
  if (String(fd.get("confirm") ?? "") !== t.team.name) return { error: "Type the team name exactly to delete it." };
  await deleteTeamAndWebhooks(t.store, t.team.id);
  redirect("/");
}
