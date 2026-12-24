"use client";

import { useActionState, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { changePasswordAction, createResetLinkAction, removeTeamMemberAction } from "@/server/team-admin-actions";
import { Field, buttonClass, quietButtonClass } from "./ui";

const errorClass = "w-full text-sm font-medium text-red-700 dark:text-red-300";

/** The controls beside one person in the team list: reset link (site admin), remove or leave. */
export function PersonAdmin({
  team,
  teamName,
  personId,
  name,
  self,
  canRemove,
  canReset,
}: {
  team: string;
  teamName: string;
  personId: string;
  name: string;
  self: boolean;
  canRemove: boolean;
  canReset: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removal, remove, removing] = useActionState(removeTeamMemberAction, {});
  const [reset, makeLink, making] = useActionState(createResetLinkAction, {});
  const ids = (
    <>
      <input type="hidden" name="team" value={team} />
      <input type="hidden" name="personId" value={personId} />
    </>
  );
  return (
    <>
      <span className="ml-auto flex gap-2">
        {canReset && !self ? (
          <form action={makeLink}>
            {ids}
            <button type="submit" disabled={making} className={quietButtonClass} aria-label={`Reset password for ${name}`}>
              Reset password
            </button>
          </form>
        ) : null}
        {canRemove && !confirming ? (
          <button
            type="button"
            className={quietButtonClass}
            aria-label={self ? "Leave team" : `Remove ${name} from team`}
            onClick={() => setConfirming(true)}
          >
            {self ? "Leave team" : "Remove from team"}
          </button>
        ) : null}
      </span>
      {canRemove && confirming ? (
        <form action={remove} className="flex w-full flex-wrap items-center gap-2 text-sm">
          {ids}
          <p className="w-full">
            {self ? `Leave ${teamName}? You lose access to it.` : `Remove ${name} from ${teamName}? They lose access to it.`} Messages and tasks stay.
          </p>
          <button type="submit" disabled={removing} className={quietButtonClass}>
            {self ? `Yes, leave ${teamName}` : `Yes, remove ${name}`}
          </button>
          <button type="button" className={quietButtonClass} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </form>
      ) : null}
      {removal.error ? (
        <p role="alert" className={errorClass}>
          {removal.error}
        </p>
      ) : null}
      {reset.url ? (
        <p className="w-full text-sm">
          Copy this link now and send it to {name}. It works once, for one hour.
          <code className="block select-all break-all" data-testid="reset-link">
            {reset.url}
          </code>
        </p>
      ) : null}
    </>
  );
}

export function ChangePassword() {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ ok?: string; error?: string }>({});
  const [pending, setPending] = useState(false);
  if (!open) {
    return (
      <p>
        <button type="button" className={quietButtonClass} onClick={() => setOpen(true)}>
          Change password
        </button>
      </p>
    );
  }
  return (
    <form
      method="post"
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        setPending(true);
        setState({});
        try {
          const result = await changePasswordAction(fd);
          setState(result);
          if (result.ok) form.reset();
        } catch {
          setState({ error: "Something went wrong. Try again." });
        }
        setPending(false);
      }}
    >
      <Field label="Current password" name="current" type="password" autoComplete="current-password" />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters." />
      {state.error ? (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-sm">
          {state.ok}
        </p>
      ) : null}
      <span className="flex gap-2">
        <button type="submit" disabled={pending || !hydrated} className={buttonClass}>
          Save new password
        </button>
        <button type="button" className={quietButtonClass} onClick={() => (setOpen(false), setState({}))}>
          Cancel
        </button>
      </span>
    </form>
  );
}
