import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/AuthForms";
import { AuthShell } from "@/landing/AuthShell";
import { currentPerson } from "@/server/access";
import { matchInvite } from "@/server/invites";
import { joinLimitProblem } from "@/server/plan-limits";
import { getStore } from "@/server/store";
import { joinTeamAction } from "./actions";
import { SubmitButton } from "@/ui";
import "../signin/auth.css";

export const metadata = { title: "Rooms: invite" };

function Card({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <AuthShell title={title} lines={[]} hostButton={false} footer={footer}>
      {children}
    </AuthShell>
  );
}

export default async function InvitePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const here = `/invite?token=${encodeURIComponent(token)}`;
  const person = await currentPerson();

  if (!person) {
    return (
      <Card title="You are invited to a team">
        <div className="af-stack">
          <Link className="rc-btn" href={`/signup?invite=${encodeURIComponent(token)}`}>
            Create an account
          </Link>
          <Link className="rc-btn-quiet" href={`/signin?next=${encodeURIComponent(here)}`}>
            I have an account
          </Link>
        </div>
      </Card>
    );
  }

  const store = await getStore();
  const invite = await matchInvite(await store.listTeamInvites({ email: person.email }), token);
  const team = invite ? await store.getTeam(invite.teamId) : undefined;

  if (!team) {
    return (
      <Card title="Invite link">
        <p className="s">This invite link does not work for the account you are signed in with.</p>
        <SignOutButton className="rc-btn" callbackUrl={here} />
      </Card>
    );
  }

  const full = await joinLimitProblem(store, team.id, person.id);
  if (full) {
    return (
      <Card title={`Join ${team.name}?`} footer={<span className="l">Signed in as {person.email}</span>}>
        <p className="s">{full}</p>
      </Card>
    );
  }

  const inviter = invite ? await store.getPerson(invite.invitedByPersonId) : undefined;
  return (
    <Card title={`Join ${team.name}?`} footer={<span className="l">Signed in as {person.email}</span>}>
      {inviter ? <p className="s">{inviter.name} invited you to this team.</p> : null}
      <form action={joinTeamAction}>
        <input type="hidden" name="token" value={token} />
        <SubmitButton>Join {team.name}</SubmitButton>
      </form>
    </Card>
  );
}
