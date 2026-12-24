"use client";

import Link from "next/link";
import { useState } from "react";
import { PasswordField, useWaiting } from "@/components/AuthForms";
import { useHydrated } from "@/lib/use-hydrated";
import { resetPasswordAction } from "@/server/team-admin-actions";
import { SubmitButton } from "@/ui";

export function ResetForm({ token }: { token: string }) {
  const hydrated = useHydrated();
  const [state, setState] = useState<{ ok?: string; error?: string }>({});
  const [pending, setPending] = useWaiting();
  if (state.ok) {
    return (
      <p role="status">
        {state.ok} <Link href="/signin">Sign in</Link>
      </p>
    );
  }
  // "The passwords do not match" belongs to the second field; the length rules to the first.
  const second = /match/i.test(state.error ?? "");
  const first = !second && /password/i.test(state.error ?? "");
  return (
    <form
      method="post"
      className="af-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setState({});
        try {
          setState(await resetPasswordAction(fd));
        } catch {
          setState({ error: "Something went wrong. Try again." });
        }
        setPending(false);
      }}
    >
      <input type="hidden" name="token" value={token} />
      <PasswordField label="New password" name="password" autoComplete="new-password" minLength={12} hint="At least 12 characters." error={first ? state.error : null} />
      <PasswordField label="New password again" name="confirm" autoComplete="new-password" minLength={12} error={second ? state.error : null} />
      {state.error && !first && !second ? (
        <p role="alert" className="rc-error">
          {state.error}
        </p>
      ) : null}
      <SubmitButton pending={pending} disabled={!hydrated}>
        Set new password
      </SubmitButton>
    </form>
  );
}
