"use client";

import "./start-form.css";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { FormState } from "@/server/actions";
import { buttonClass } from "@/components/ui";

/** `field` is the name of the input a refusal is about; without it the sentence sits above the buttons. */
export type StartResult = { ok?: string; error?: string; ref?: string; field?: string };

/** What one input needs to show its own error: attributes for the control, and the sentence to put under it. */
export type FieldError = (name: string) => {
  a11y: { "aria-invalid"?: true; "aria-describedby"?: string };
  error: ReactNode;
};

interface Props {
  /** The words on the opening button and the form's name. */
  label: string;
  /** The submit button, when it should not repeat the label. */
  submit?: string;
  action: (prev: FormState, fd: FormData) => Promise<StartResult>;
  /** Hidden fields sent with the form (team, room, item). */
  fields: Record<string, string>;
  children: (field: FieldError) => ReactNode;
  onDone?: (r: StartResult) => void;
  onOpenChange?: (open: boolean) => void;
}

/** A quiet button that opens a small form in place. Escape or Cancel closes it and focus goes back to the button. */
export function StartForm(props: Props) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);

  function change(next: boolean) {
    restore.current = !next;
    setOpen(next);
  }

  useEffect(() => {
    if (!open && restore.current) {
      restore.current = false;
      opener.current?.focus();
    }
  }, [open]);

  if (open) return <Body {...props} close={() => change(false)} />;
  return (
    <div className="sf-open">
      <button ref={opener} type="button" className="rm-act" aria-expanded={false} onClick={() => change(true)}>
        {props.label}
      </button>
    </div>
  );
}

function Body({ label, submit = label, action, fields, children, onDone, onOpenChange, close }: Props & { close: () => void }) {
  const heading = useId();
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: StartResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (!r.error) {
      close();
      onDone?.(r);
    }
    return r;
  }, {});

  // The page hears about the form by its life on screen, so it also hears when another decision replaces it.
  const notify = useRef(onOpenChange);
  useEffect(() => {
    const tell = notify.current;
    tell?.(true);
    return () => tell?.(false);
  }, []);

  // useActionState keeps the last refusal until the next send, so editing the field it names retires it here.
  const [edited, setEdited] = useState<StartResult | null>(null);
  const refusal = state.error && edited !== state ? state : null;
  const sentence = (id?: string) => (
    <p id={id} role="alert" className="sf-error font-medium text-red-700 dark:text-red-300">
      {refusal?.error}
    </p>
  );
  const field: FieldError = (name) => {
    const mine = refusal?.field === name;
    const id = `${heading}-${name}`;
    return { a11y: mine ? { "aria-invalid": true, "aria-describedby": id } : {}, error: mine ? sentence(id) : null };
  };

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea")?.focus();
  }, []);

  return (
    <form
      ref={form}
      className="sf"
      action={formAction}
      noValidate
      aria-labelledby={heading}
      // Submit by hand: a form action would clear what was typed when the server refuses.
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      onChange={(e) => {
        const name = (e.target as unknown as HTMLInputElement).name;
        if (state.error && name === state.field) setEdited(state);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <h3 className="sf-title" id={heading}>
        {label}
      </h3>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children(field)}
      {refusal && !refusal.field ? sentence() : null}
      <div className="sf-acts">
        <button type="submit" className={buttonClass} aria-disabled={pending || undefined}>
          {pending ? "Working…" : submit}
        </button>
        <button type="button" className="rm-act rm-act-text" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
