"use client";

import { signOut } from "next-auth/react";
import { useRef, useState } from "react";
import { ConfirmStep } from "@/ui";
import { deleteAccountAction } from "@/server/account-actions";
import { useHydrated } from "@/lib/use-hydrated";

/** Delete your own account: your email and password, in a second step. */
export function DeleteAccount() {
  // Read from the fields themselves: closing the step removes them, and the password with them.
  const email = useRef<HTMLInputElement>(null);
  const current = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hydrated = useHydrated();

  async function remove() {
    const fd = new FormData();
    fd.set("email", email.current?.value ?? "");
    fd.set("current", current.current?.value ?? "");
    setPending(true);
    setError("");
    try {
      const result = await deleteAccountAction(fd);
      if (result.ok) await signOut({ callbackUrl: "/" });
      else setError(result.error ?? "Something went wrong. Try again.");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <ConfirmStep
      disabled={!hydrated}
      label="Delete account"
      title="Delete your account?"
      detail="This deletes your account and any team where you are the only member; what you wrote in other teams stays there, without your name."
      confirmLabel="Delete my account"
      pending={pending}
      onConfirm={() => void remove()}
    >
      <label className="rc-label" htmlFor="da-email">
        Your email
      </label>
      <input ref={email} id="da-email" name="email" type="email" autoComplete="username" required className="rc-input" />
      <label className="rc-label" htmlFor="da-current">
        Password to confirm
      </label>
      <input ref={current} id="da-current" name="current" type="password" autoComplete="current-password" required className="rc-input" />
      {error ? (
        <p className="rc-error" role="alert">
          {error}
        </p>
      ) : null}
    </ConfirmStep>
  );
}
