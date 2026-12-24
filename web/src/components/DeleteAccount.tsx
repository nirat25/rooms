"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";
import { ConfirmStep } from "@/ui";
import { deleteAccountAction } from "@/server/account-actions";
import { useHydrated } from "@/lib/use-hydrated";

/** Delete your own account: your email and password, in a second step. */
export function DeleteAccount() {
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hydrated = useHydrated();

  async function remove() {
    const fd = new FormData();
    fd.set("email", email);
    fd.set("current", current);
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
      <input id="da-email" name="email" type="email" autoComplete="username" required className="rc-input" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="rc-label" htmlFor="da-current">
        Password to confirm
      </label>
      <input id="da-current" name="current" type="password" autoComplete="current-password" required className="rc-input" value={current} onChange={(e) => setCurrent(e.target.value)} />
      {error ? (
        <p className="rc-error" role="alert">
          {error}
        </p>
      ) : null}
    </ConfirmStep>
  );
}
