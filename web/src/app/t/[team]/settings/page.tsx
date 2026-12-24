import { notFound } from "next/navigation";
import { canManageTeam, inEmailList } from "@rooms/core";
import { loadTeamAccess } from "@/server/access";
import { planUsage } from "@/server/plan-limits";
import { setInviteOnlyAction } from "@/server/actions";
import { SettingsView } from "./SettingsView";

export const dynamic = "force-dynamic";

export default async function TeamSettingsPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const isOwner = canManageTeam(t.membership, t.team.id);
  const isSiteAdmin = inEmailList(process.env.ROOMS_ADMIN_EMAILS, t.person.email);
  const owners = (await t.store.listMemberships({ teamId: t.team.id })).filter((m) => m.role === "owner").length;
  const usage = await planUsage(t.store, t.team.id);
  return (
    <SettingsView
      team={t.team.slug}
      teamName={t.team.name}
      meId={t.person.id}
      meName={t.person.name}
      isOwner={isOwner}
      canLeave={!isOwner || owners > 1}
      join={isSiteAdmin ? { inviteOnly: (await t.store.getSetting("signup_invite_only")) === "1", action: setInviteOnlyAction } : undefined}
      plan={usage ? { usage, canChange: isSiteAdmin } : undefined}
    />
  );
}
