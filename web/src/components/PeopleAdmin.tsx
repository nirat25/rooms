"use client";

import { signOut } from "next-auth/react";
import { useActionState, useState } from "react";
import { ConfirmStep, CopyButton, SubmitButton } from "@/ui";
import { changePasswordAction, createResetLinkAction, removeTeamMemberAction } from "@/server/team-admin-actions";
import { useHydrated } from "@/lib/use-hydrated";

/** What can be done to one person: reset link, remove from the team, or leave it. */
export function PersonAdmin({ team, teamName, personId, name, self, canRemove, canReset }: { team: string; teamName: string; personId: string; name: string; self: boolean; canRemove: boolean; canReset: boolean }) {
  const [removal, removeAction, removing] = useActionState(removeTeamMemberAction, {});
  const [reset, resetAction, resetting] = useActionState(createResetLinkAction, {});
  const hydrated = useHydrated();
  if (!canRemove && !canReset) return null;
  const hidden = (
    <>
      <input type="hidden" name="team" value={team} />
      <input type="hidden" name="personId" value={personId} />
    </>
  );
  return (
    <div className="pa">
      <div className="pa-acts">
        {canReset ? (
          <form action={resetAction}>
            {hidden}
            <SubmitButton tone="quiet" pending={resetting} disabled={!hydrated} aria-label={`Reset password for ${name}`}>
              Reset password
            </SubmitButton>
          </form>
        ) : null}
        {canRemove ? (
          <ConfirmStep
            disabled={!hydrated}
            label={
              self ? (
                "Leave team"
              ) : (
                <span>
                  Remove<span className="sr-only"> {name}</span> from team
                </span>
              )
            }
            title={self ? `Leave ${teamName}?` : `Remove ${name} from ${teamName}?`}
            detail={`${self ? "You lose access to it." : "They lose access to it."} Messages and tasks stay.`}
            confirmLabel={self ? `Yes, leave ${teamName}` : `Yes, remove ${name}`}
            pending={removing}
            action={removeAction}
          >
            {hidden}
          </ConfirmStep>
        ) : null}
      </div>
      {removal.error ? (
        <p className="rc-error" role="alert">
          {removal.error}
        </p>
      ) : null}
      {reset.error ? (
        <p className="rc-error" role="alert">
          {reset.error}
        </p>
      ) : null}
      {reset.url ? (
        <div className="pa-link">
          <p>Copy this link now and send it to {name}. It works once, for one hour.</p>
          <code data-testid="reset-link">{reset.url}</code>
          <CopyButton text={reset.url} label="Copy link" />
        </div>
      ) : null}
    </div>
  );
}

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hydrated = useHydrated();

  async function save(fd: FormData) {
    setPending(true);
    setError("");
    try {
      const result = await changePasswordAction(fd);
      if (result.ok) await signOut({ callbackUrl: "/signin?changed=1" });
      else setError(result.error ?? "Something went wrong. Try again.");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" className="rc-btn-quiet" disabled={!hydrated} aria-expanded={open} onClick={() => setOpen(!open)}>
        Change password
      </button>
      {open ? (
        <form
          method="post"
          className="st-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save(new FormData(e.currentTarget));
          }}
        >
          <label className="rc-label" htmlFor="current">
            Current password
          </label>
          <input id="current" name="current" type="password" autoComplete="current-password" required className="rc-input" autoFocus />
          <label className="rc-label" htmlFor="password">
            New password
          </label>
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required className="rc-input" aria-describedby="password-hint" />
          <p className="st-note" id="password-hint">
            At least 12 characters.
          </p>
          {error ? (
            <p className="rc-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="st-acts">
            <SubmitButton pending={pending}>Save new password</SubmitButton>
            <button type="button" className="rc-btn-quiet" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
