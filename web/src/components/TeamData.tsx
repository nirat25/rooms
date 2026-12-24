"use client";

import { useActionState, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { deleteTeamAction } from "@/server/data-actions";
import { inputClass, quietButtonClass } from "./ui";

const errorClass = "w-full text-sm font-medium text-red-700 dark:text-red-300";

/** For owners, in the team menu: take the team's data away, or delete the team. */
export function TeamData({ team, teamName }: { team: string; teamName: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, remove, removing] = useActionState(deleteTeamAction, {});
  const hydrated = useHydrated();
  return (
    <section className="space-y-2" aria-label="Team data">
      <p className="rs-label">Team data</p>
      <p className="rs-links1">
        <a href={`/t/${team}/export.json`} download>
          Download everything (JSON)
        </a>
      </p>
      {!confirming ? (
        <button type="button" disabled={!hydrated} className={quietButtonClass} onClick={() => setConfirming(true)}>
          Delete this team
        </button>
      ) : (
        <form action={remove} className="flex w-full flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="team" value={team} />
          <p className={errorClass}>This removes every room, task and decision of {teamName}. It cannot be undone.</p>
          <label className="w-full">
            Type <strong>{teamName}</strong> to confirm
            <input name="confirm" type="text" required autoComplete="off" className={inputClass} />
          </label>
          {state.error ? (
            <p role="alert" className={errorClass}>
              {state.error}
            </p>
          ) : null}
          <button type="submit" disabled={removing} className={quietButtonClass}>
            Yes, delete {teamName}
          </button>
          <button type="button" className={quietButtonClass} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}
