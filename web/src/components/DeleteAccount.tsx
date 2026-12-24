"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { deleteAccountAction } from "@/server/account-actions";
import { Field, buttonClass, quietButtonClass } from "./ui";

export function DeleteAccount() {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (!open) {
    return (
      <p>
        <button type="button" className={quietButtonClass} onClick={() => setOpen(true)}>
          Delete account
        </button>
      </p>
    );
  }
  return (
    <form
      method="post"
      aria-label="Delete account"
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        try {
          const result = await deleteAccountAction(fd);
          if (result.ok) return await signOut({ callbackUrl: "/" });
          setError(result.error ?? null);
        } catch {
          setError("Something went wrong. Try again.");
        }
        setPending(false);
      }}
    >
      <p className="text-sm">
        This deletes your account and any team where you are the only member; what you wrote in other teams stays there, without your name.
      </p>
      <Field label="Your email" name="email" type="email" autoComplete="off" />
      <Field label="Password to confirm" name="current" type="password" autoComplete="current-password" />
      {error ? (
        <p role="alert" className="w-full text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}
      <span className="flex gap-2">
        <button type="submit" disabled={pending || !hydrated} className={buttonClass}>
          Delete my account
        </button>
        <button type="button" className={quietButtonClass} onClick={() => (setOpen(false), setError(null))}>
          Cancel
        </button>
      </span>
    </form>
  );
}
