"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/server/actions";
import { buttonClass } from "./ui";

export function Messages({ state }: { state: FormState }) {
  return (
    <>
      {state.error ? (
        <p role="alert" className="text-base font-medium text-red-700 dark:text-red-300">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-base">
          {state.ok}
        </p>
      ) : null}
    </>
  );
}

/** A form bound to a server action. Shows errors inline and clears fields after success. */
export function ActionForm({
  action,
  submitLabel,
  className = "space-y-4",
  children,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  submitLabel: string;
  className?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <Messages state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Working…" : submitLabel}
      </button>
    </form>
  );
}
