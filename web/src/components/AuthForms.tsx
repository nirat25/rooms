"use client";

import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import { useState } from "react";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { useHydrated } from "@/lib/use-hydrated";
import { signUpAction } from "@/server/actions";
import { Field, buttonClass, quietButtonClass } from "./ui";

async function doSignIn(email: string, password: string): Promise<string | null> {
  const res = await signIn("credentials", { email, password, redirect: false });
  if (res?.error === TOO_MANY_TRIES) return TOO_MANY_TRIES;
  return res?.ok ? null : "Email or password is not correct.";
}

/**
 * Where to go after sign-in: `?next=` in the address, if it is a path on this site; anything else goes home.
 * One leading "/" only, and the parsed address must keep this origin (the parser drops tabs and reads "\\" as "/").
 */
function returnAddress(): string {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.href : "/";
}

/** "Create an account" on the sign-in screen. Someone who came from an invite link keeps their invite. */
export function CreateAccountLink() {
  const hydrated = useHydrated();
  let href = "/signup";
  if (hydrated) {
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    const token = next.startsWith("/invite?") ? new URLSearchParams(next.slice("/invite?".length)).get("token") : null;
    if (token) href = `/signup?invite=${encodeURIComponent(token)}`;
  }
  return <Link href={href}>Create an account</Link>;
}

export function SignInForm() {
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        const err = await doSignIn(String(fd.get("email")), String(fd.get("password")));
        if (err) {
          setError(err);
          setPending(false);
        } else {
          window.location.assign(returnAddress());
        }
      }}
    >
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      {error ? (
        <p role="alert" className="font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending || !hydrated} className={buttonClass}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function SignUpForm({ next = "/", defaultEmail = "", invite = "" }: { next?: string; defaultEmail?: string; invite?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();
  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        let result;
        try {
          result = await signUpAction({}, fd);
        } catch {
          setError("Something went wrong. Try again.");
          setPending(false);
          return;
        }
        if (result.error) {
          setError(result.error);
          setPending(false);
          return;
        }
        const err = await doSignIn(String(fd.get("email")), String(fd.get("password")));
        if (err) {
          setError("Your account was created, but sign-in failed. Try signing in.");
          setPending(false);
        } else {
          window.location.assign(next);
        }
      }}
    >
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      <Field label="Name" name="name" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={defaultEmail} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        hint="At least 12 characters."
      />
      {error ? (
        <p role="alert" className="font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending || !hydrated} className={buttonClass}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}

export function SignOutButton({ className, callbackUrl = "/" }: { className?: string; callbackUrl?: string } = {}) {
  return (
    <button type="button" className={className ?? quietButtonClass} onClick={() => signOut({ callbackUrl })}>
      Sign out
    </button>
  );
}
