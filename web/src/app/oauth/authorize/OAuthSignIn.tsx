"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { PasswordField, TextField, useWaiting } from "@/components/AuthForms";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { useHydrated } from "@/lib/use-hydrated";
import { SubmitButton } from "@/ui";

/** Sign in inside the OAuth flow, then reload the same authorization request (the URL carries it). */
export function OAuthSignIn() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useWaiting();
  const hydrated = useHydrated();
  return (
    <form
      method="post"
      className="af-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        const res = await signIn("credentials", { email: String(fd.get("email")), password: String(fd.get("password")), redirect: false });
        if (res?.ok && !res.error) {
          window.location.reload();
        } else {
          setError(res?.error === TOO_MANY_TRIES ? TOO_MANY_TRIES : "Email or password is not correct.");
          setPending(false);
        }
      }}
    >
      <TextField label="Email" name="email" type="email" autoComplete="email" />
      <PasswordField label="Password" name="password" autoComplete="current-password" error={error} />
      <SubmitButton type={hydrated ? "submit" : "button"} pending={pending} disabled={!hydrated}>
        Sign in
      </SubmitButton>
    </form>
  );
}
