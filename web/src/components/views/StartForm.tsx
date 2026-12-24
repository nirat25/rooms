"use client";

import "./start-form.css";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { FormState } from "@/server/actions";
import { SubmitButton } from "@/ui";
import { DUR_CLOSE_MS } from "@/ui/motion";
import { followFocus } from "@/ui/focus";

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
  /** On a narrow screen the form can be a whole step: this names the way back. */
  back?: string;
  /** Cancel or Escape: what was typed is no longer wanted. */
  onCancel?: () => void;
}

/** A confirmation said beside the button that did it. Screen readers hear it from the page's status region. */
export function Said({ text }: { text: string }) {
  return (
    <span className="sf-said" aria-hidden="true">
      {text}
    </span>
  );
}

/** A quiet button that opens a small form in place. Escape or Cancel folds it away and focus goes back to the button. */
export function StartForm(props: Props) {
  const [phase, setPhase] = useState<"closed" | "opening" | "open" | "closing">("closed");
  /** A new number for each opening, so a form opened again starts empty. */
  const [turn, setTurn] = useState(0);
  const opener = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  const idle = phase === "closed" || phase === "closing";

  function change(next: boolean) {
    restore.current = !next;
    if (next) setTurn((t) => t + 1);
    setPhase(next ? "opening" : "closing");
  }

  useEffect(() => {
    if (phase === "opening") {
      const frame = requestAnimationFrame(() => setPhase("open"));
      return () => cancelAnimationFrame(frame);
    }
    if (phase !== "closing") return;
    if (restore.current) {
      restore.current = false;
      opener.current?.focus();
    }
    const t = setTimeout(() => setPhase("closed"), DUR_CLOSE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  return (
    <>
      {idle ? (
        <div className="sf-open">
          <button ref={opener} type="button" className="rc-btn-quiet" aria-expanded={false} onClick={() => change(true)}>
            {props.label}
          </button>
        </div>
      ) : null}
      {phase === "closed" ? null : (
        <div className="rc-reveal sf-fold" data-open={phase === "open"} inert={phase === "closing"}>
          <div>
            <Body key={turn} {...props} shown={phase === "open"} gone={idle} close={() => change(false)} />
          </div>
        </div>
      )}
    </>
  );
}

function Body({ label, submit = label, action, fields, children, onDone, onOpenChange, back, onCancel, shown, gone, close }: Props & { shown: boolean; gone: boolean; close: () => void }) {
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
    if (gone) return;
    const tell = notify.current;
    tell?.(true);
    return () => tell?.(false);
  }, [gone]);

  // useActionState keeps the last refusal until the next send, so editing the field it names retires it here.
  const [edited, setEdited] = useState<StartResult | null>(null);
  const refusal = state.error && edited !== state ? state : null;
  const sentence = (id?: string) => (
    <p id={id} role="alert" className="sf-error rc-error">
      {refusal?.error}
    </p>
  );
  const field: FieldError = (name) => {
    const mine = refusal?.field === name;
    const id = `${heading}-${name}`;
    return { a11y: mine ? { "aria-invalid": true, "aria-describedby": id } : {}, error: mine ? sentence(id) : null };
  };

  useEffect(() => {
    if (shown) followFocus(form.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea"));
  }, [shown]);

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
        onCancel?.();
        close();
      }}
    >
      {back ? (
        <button type="button" className="sf-back" onClick={close}>
          <span aria-hidden="true">‹ </span>
          {back}
        </button>
      ) : null}
      <h3 className="sf-title" id={heading}>
        {label}
      </h3>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children(field)}
      {refusal && !refusal.field ? sentence() : null}
      <div className="sf-acts">
        <SubmitButton pending={pending}>{submit}</SubmitButton>
        <button
          type="button"
          className="rc-btn-quiet"
          onClick={() => {
            onCancel?.();
            close();
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
