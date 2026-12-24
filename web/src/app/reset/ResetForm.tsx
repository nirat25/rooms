"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, buttonClass } from "@/components/ui";
import { useHydrated } from "@/lib/use-hydrated";
import { resetPasswordAction } from "@/server/team-admin-actions";

export function ResetForm({ token }: { token: string }) {
  const hydrated = useHydrated();
  const [state, setState] = useState<{ ok?: string; error?: string }>({});
  const [pending, setPending] = useState(false);
  if (state.ok) {
    return (
      <p role="status">
        {state.ok} <Link href="/signin">Sign in</Link>
      </p>
    );
  }
  return (
    <form
      method="post"
      className="space-y-4"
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
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters." />
      <Field label="New password again" name="confirm" type="password" autoComplete="new-password" minLength={12} />
      {state.error ? (
        <p role="alert" className="font-medium text-red-700 dark:text-red-300">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending || !hydrated} className={buttonClass}>
        Set new password
      </button>
    </form>
  );
}
