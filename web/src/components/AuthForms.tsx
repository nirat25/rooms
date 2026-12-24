"use client";

import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import { useEffect, useId, useState } from "react";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { useHydrated } from "@/lib/use-hydrated";
import { signUpAction } from "@/server/actions";
import { SubmitButton } from "@/ui";
import { inputClass, quietButtonClass } from "./ui";
import "@/app/signin/auth.css";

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

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;
type FieldProps = InputProps & { label: string; name: string; hint?: string; error?: string | null };

/** A labelled field with its hint and its error. */
export function TextField({ label, name, hint, error, type = "text", ...rest }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const password = type === "password";
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  const input = (
    <input
      id={id}
      name={name}
      required
      {...rest}
      type={password && shown ? "text" : type}
      className={inputClass}
      aria-invalid={error ? true : undefined}
      aria-describedby={described || undefined}
    />
  );
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {password ? (
        <div className="af-pass">
          {input}
          <button type="button" className="af-eye" aria-controls={id} onClick={() => setShown((s) => !s)}>
            {shown ? "Hide" : "Show"}
            <span className="rc-sr"> password</span>
          </button>
        </div>
      ) : (
        input
      )}
      {error ? (
        <p id={`${id}-error`} role="alert" className="rc-error">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="af-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "type">) {
  return <TextField {...props} type="password" />;
}

/**
 * Waiting that lasts until the next page is there. It only ends when the server refuses,
 * or when the browser brings this page back from its cache.
 */
export function useWaiting() {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) setPending(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  return [pending, setPending] as const;
}

type Problem = { field: "name" | "email" | "password" | "form"; text: string };

function placeSignUpError(text: string): Problem {
  if (/password/i.test(text)) return { field: "password", text };
  if (/name/i.test(text)) return { field: "name", text };
  if (/email|invite|account/i.test(text)) return { field: "email", text };
  return { field: "form", text };
}

function FormError({ problem }: { problem: Problem | null }) {
  return problem?.field === "form" ? (
    <p role="alert" className="rc-error">
      {problem.text}
    </p>
  ) : null;
}

export function SignInForm() {
  const hydrated = useHydrated();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pending, setPending] = useWaiting();
  return (
    <form
      method="post"
      className="af-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setProblem(null);
        const err = await doSignIn(String(fd.get("email")), String(fd.get("password")));
        if (err) {
          setProblem({ field: err === TOO_MANY_TRIES ? "form" : "password", text: err });
          setPending(false);
        } else {
          window.location.assign(returnAddress());
        }
      }}
    >
      <TextField label="Email" name="email" type="email" autoComplete="email" />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        error={problem?.field === "password" ? problem.text : null}
      />
      <FormError problem={problem} />
      <SubmitButton pending={pending} disabled={!hydrated}>
        Sign in
      </SubmitButton>
    </form>
  );
}

export function SignUpForm({ next = "/", defaultEmail = "", invite = "" }: { next?: string; defaultEmail?: string; invite?: string }) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pending, setPending] = useWaiting();
  const hydrated = useHydrated();
  const errorFor = (field: Problem["field"]) => (problem?.field === field ? problem.text : null);
  return (
    <form
      method="post"
      className="af-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setProblem(null);
        const fail = (p: Problem) => {
          setProblem(p);
          setPending(false);
        };
        let result;
        try {
          result = await signUpAction({}, fd);
        } catch {
          fail({ field: "form", text: "Something went wrong. Try again." });
          return;
        }
        if (result.error) {
          fail(placeSignUpError(result.error));
          return;
        }
        const err = await doSignIn(String(fd.get("email")), String(fd.get("password")));
        if (err) fail({ field: "form", text: "Your account was created, but sign-in failed. Try signing in." });
        else window.location.assign(next);
      }}
    >
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      <TextField label="Name" name="name" autoComplete="name" error={errorFor("name")} />
      <TextField label="Email" name="email" type="email" autoComplete="email" defaultValue={defaultEmail} error={errorFor("email")} />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        minLength={12}
        hint="At least 12 characters."
        error={errorFor("password")}
      />
      <FormError problem={problem} />
      <SubmitButton pending={pending} disabled={!hydrated}>
        Create account
      </SubmitButton>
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
