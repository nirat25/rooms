"use client";

import { useActionState } from "react";
import { ConfirmStep } from "@/ui";
import { deleteTeamAction } from "@/server/data-actions";
import { useHydrated } from "@/lib/use-hydrated";

/** Team owners only: download everything. */
export function TeamData({ team }: { team: string }) {
  return (
    <section className="st-sec" aria-label="Team data">
      <h2>Team data</h2>
      <p>
        <a className="rc-link" href={`/t/${team}/export.json`} download>
          Download everything (JSON)
        </a>
      </p>
    </section>
  );
}

/** Team owners only: delete the team, in a second step. */
export function DeleteTeam({ team, teamName }: { team: string; teamName: string }) {
  const [state, formAction, pending] = useActionState(deleteTeamAction, {});
  const hydrated = useHydrated();
  return (
      <ConfirmStep
        disabled={!hydrated}
        label="Delete this team"
        title={`Delete ${teamName}?`}
        detail={`This removes every room, task and decision of ${teamName}. It cannot be undone.`}
        confirmLabel={`Yes, delete ${teamName}`}
        pending={pending}
        action={formAction}
      >
        <input type="hidden" name="team" value={team} />
        <label className="rc-label" htmlFor="st-confirm">
          Type <strong>{teamName}</strong> to confirm
        </label>
        <input id="st-confirm" name="confirm" required autoComplete="off" className="rc-input" />
        {state.error ? (
          <p className="rc-error" role="alert">
            {state.error}
          </p>
        ) : null}
      </ConfirmStep>
  );
}
