"use client";

import "@/components/shell/shell.css";
import "./settings.css";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Panel } from "@/ui";
import { AdminLog } from "@/components/AdminLog";
import { DeleteAccount } from "@/components/DeleteAccount";
import { ChangePassword, PersonAdmin } from "@/components/PeopleAdmin";
import { DeleteTeam, TeamData } from "@/components/TeamData";
import { TeamPlan } from "@/components/TeamPlan";
import { useHydrated } from "@/lib/use-hydrated";
import type { PlanUsage } from "@/lib/plan-usage";
import type { FormState } from "@/server/actions";

type ToggleAction = (prev: FormState, fd: FormData) => Promise<FormState>;

/** Team settings: each section shows only to people who can use it. The server checks every action again. */
export function SettingsView(props: {
  team: string;
  teamName: string;
  meId: string;
  meName: string;
  isOwner: boolean;
  canLeave: boolean;
  join?: { inviteOnly: boolean; action: ToggleAction };
  plan?: { usage: PlanUsage; canChange: boolean };
}) {
  const { team, teamName, isOwner } = props;
  const hydrated = useHydrated();
  return (
    <main className="rs-root st-root" data-ready={hydrated || undefined} style={{ backgroundImage: "url(/rooms/plates/corridor.jpg)" }}>
      <header className="rs-top">
        <div className="rs-left">
          <h1 className="rs-crumb">
            <span className="rs-crumb-t">
              <Link href={`/t/${team}`} className="rs-crumb-team st-crumb-link">
                {teamName}
              </Link>
              <span className="rs-crumb-sl" aria-hidden="true">
                /
              </span>
              <span className="rs-crumb-room">Team settings</span>
            </span>
          </h1>
        </div>
      </header>
      <div className="rs-stage">
        <Panel viewKey="settings" width="min(720px, calc(100vw - 24px))" fade title="Team settings">
          <div className="st-sheet">
            <section className="st-sec" aria-label="Your account">
              <h2>Your account</h2>
              <ChangePassword />
              <PersonAdmin team={team} teamName={teamName} personId={props.meId} name={props.meName} self canRemove={props.canLeave} canReset={false} />
            </section>
            {props.join ? <JoinSection team={team} {...props.join} /> : null}
            {props.plan ? <TeamPlan team={team} usage={props.plan.usage} canChange={props.plan.canChange} /> : null}
            {isOwner ? <TeamData team={team} /> : null}
            {isOwner ? <AdminLog team={team} /> : null}
            <section className="st-sec st-del" aria-label="Delete">
              <h2>Delete</h2>
              {isOwner ? (
                <>
                  <p>The team, with every room, task and decision in it.</p>
                  <DeleteTeam team={team} teamName={teamName} />
                </>
              ) : null}
              <p>Your account, and any team where you are the only member.</p>
              <DeleteAccount />
            </section>
          </div>
        </Panel>
      </div>
    </main>
  );
}

function JoinSection({ team, inviteOnly, action }: { team: string; inviteOnly: boolean; action: ToggleAction }) {
  const [state, formAction] = useActionState(action, {});
  const [, startTransition] = useTransition();
  const [on, setOn] = useState(inviteOnly);
  const failed = !!state.error;
  const shown = failed ? inviteOnly : on;
  return (
    <section className="st-sec" aria-label="People may join">
      <h2>People may join</h2>
      <label className="st-toggle">
        <input
          type="checkbox"
          className="rc-check"
          checked={shown}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            const fd = new FormData();
            fd.set("team", team);
            fd.set("value", next ? "on" : "off");
            startTransition(() => formAction(fd));
          }}
        />
        <span>
          <span className="st-strong">Invite-only sign-up</span>
          <span className="st-note">Only invited people can create accounts on this site.</span>
        </span>
      </label>
      <p className="st-note" role="status">
        {state.ok}
      </p>
      {failed ? (
        <p className="rc-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </section>
  );
}
