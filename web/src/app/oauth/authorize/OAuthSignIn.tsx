"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { GlassButton } from "@/ui";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";

/** Sign in inside the OAuth flow, then reload the same authorization request (the URL carries it). */
export function OAuthSignIn() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();
  return (
    <form
      method="post"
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
      <label className="oc-field">
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label className="oc-field">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error ? (
        <p role="alert" className="oc-error">
          {error}
        </p>
      ) : null}
      <div className="oc-actions">
        <GlassButton type={hydrated ? "submit" : "button"} variant="primary" disabled={pending || !hydrated}>
          {pending ? "Signing in…" : "Sign in"}
        </GlassButton>
      </div>
    </form>
  );
}
