"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { COPIED_MS, DUR_CLOSE_MS, SPINNER_AFTER_MS } from "./motion";

export type ControlTone = "main" | "quiet" | "danger";
const TONE: Record<ControlTone, string> = { main: "rc-btn", quiet: "rc-btn-quiet", danger: "rc-btn-danger" };
const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ");

export type SubmitButtonProps = ComponentProps<"button"> & {
  /** Leave out inside a `<form action>`: the button then follows the form's own status. */
  pending?: boolean;
  tone?: ControlTone;
};

/**
 * The button of a form. While pending it stays focusable (aria-disabled), ignores presses, keeps its width and
 * its accessible name, and swaps the visible label for a spinner after 400 ms.
 */
export function SubmitButton({ children, pending, tone = "main", className, type = "submit", onClick, ...rest }: SubmitButtonProps) {
  const form = useFormStatus();
  const busy = pending ?? form.pending;
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setLate(true), SPINNER_AFTER_MS);
    return () => {
      clearTimeout(t);
      setLate(false);
    };
  }, [busy]);
  const slow = busy && late;
  return (
    <button
      {...rest}
      type={type}
      className={cx(TONE[tone], className)}
      aria-disabled={busy || rest["aria-disabled"] || undefined}
      data-pending={busy || undefined}
      data-slow={slow || undefined}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        // Also stops Enter in a field: implicit submission clicks this button.
        if (busy) e.preventDefault();
        else onClick?.(e);
      }}
    >
      <span className="rc-btn-label">{children}</span>
      {slow ? <span className="rc-spin" aria-hidden="true" /> : null}
    </button>
  );
}

/** A tick that draws when `on` turns true. It does not draw if it is already on when first shown. */
export function Check({ on, size = 16 }: { on: boolean; size?: number }) {
  const [wasOff, setWasOff] = useState(!on);
  if (!on && !wasOff) setWasOff(true);
  return (
    <svg className="rc-tick" width={size} height={size} viewBox="0 0 16 16" data-on={on || undefined} data-draw={(on && wasOff) || undefined} aria-hidden="true" focusable="false">
      <path d="M3 8.5 6.5 12 13 4.5" pathLength={1} />
    </svg>
  );
}

/** For browsers or frames that refuse the async clipboard. */
function copyByHand(text: string): boolean {
  const before = document.activeElement as HTMLElement | null;
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  before?.focus({ preventScroll: true });
  return ok;
}

export type CopyButtonProps = Omit<ComponentProps<"button">, "children"> & {
  text: string;
  label?: string;
  tone?: ControlTone;
};

type CopyState = "idle" | "done" | "failed";

/** Copy to the clipboard. The label becomes "Copied" with a drawn tick for 1.6 s; the width never changes. */
export function CopyButton({ text, label = "Copy", tone = "quiet", className, onClick, ...rest }: CopyButtonProps) {
  const [{ state, prev, n }, setShown] = useState<{ state: CopyState; prev: CopyState; n: number }>({ state: "idle", prev: "idle", n: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const words: Record<CopyState, string> = { idle: label, done: "Copied", failed: "Copy failed" };
  const show = (next: CopyState) => setShown((s) => (s.state === next ? s : { state: next, prev: s.state, n: s.n + 1 }));

  async function copy() {
    let ok: boolean;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = copyByHand(text);
    }
    show(ok ? "done" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => show("idle"), COPIED_MS);
  }

  return (
    <>
      <button
        {...rest}
        type="button"
        className={cx(TONE[tone], className)}
        data-state={state}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) void copy();
        }}
      >
        <span className="rc-swap">
          <span className="rc-swap-size" aria-hidden="true" data-a={label} data-b="Copied" />
          <span className="rc-swap-size" aria-hidden="true" data-a={words.failed} data-b="Copied" />
          <span className="rc-swap-now" data-fresh={n % 2 ? "a" : n ? "b" : undefined} key={n}>
            {/* Mounted off and then turned on, so the tick draws. */}
            <DrawnIn on={state === "done"} />
            {words[state]}
          </span>
          {n ? <span className="rc-swap-out" aria-hidden="true" data-label={words[prev]} key={`out-${n}`} /> : null}
        </span>
      </button>
      {/* Words that do not repeat the label, so a search for "Copied" finds one thing. */}
      <span className="rc-sr" aria-live="polite">
        {state === "done" ? "Text is on the clipboard" : state === "failed" ? "The clipboard refused. Select the text and copy it." : ""}
      </span>
    </>
  );
}

/** A tick that is new on screen and should still draw. */
function DrawnIn({ on }: { on: boolean }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(f);
  }, []);
  return on ? <Check on={shown} /> : null;
}

export type ConfirmStepProps = {
  /** The opening button. */
  label: ReactNode;
  title: ReactNode;
  /** What is lost. */
  detail: ReactNode;
  confirmLabel: ReactNode;
  pending?: boolean;
  onConfirm?: () => void;
  /** A form action; `children` are inside that form. */
  action?: ComponentProps<"form">["action"];
  /** Hidden inputs, a type-to-confirm field, an error sentence. */
  children?: ReactNode;
  disabled?: boolean;
  className?: string;
};

/**
 * Delete, remove, leave: a quiet button that opens a second step in place. Focus goes to Cancel; Escape or
 * Cancel closes it and returns focus. It renders its own form, so do not put it inside another form.
 */
export function ConfirmStep({ label, title, detail, confirmLabel, pending, onConfirm, action, children, disabled, className }: ConfirmStepProps) {
  const [open, setOpen] = useState(false);
  // The step stays in the page while it closes, then leaves it (typed text is cleared).
  const [present, setPresent] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();

  function change(next: boolean) {
    if (next) setPresent(true);
    setOpen(next);
    if (!next) opener.current?.focus();
  }
  useEffect(() => {
    if (open) {
      cancel.current?.focus({ preventScroll: true });
      cancel.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    const t = setTimeout(() => setPresent(false), DUR_CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <div
      className={cx("rc-confirm", className)}
      onKeyDown={(e) => {
        if (!open || e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        change(false);
      }}
    >
      <button ref={opener} type="button" className="rc-btn-quiet" disabled={disabled} aria-expanded={open} aria-controls={id} onClick={() => change(!open)}>
        {label}
      </button>
      <div className="rc-reveal" id={id} data-open={open}>
        <div>
          {present ? (
            <form
              className="rc-confirm-box"
              aria-labelledby={`${id}-title`}
              aria-describedby={`${id}-detail`}
              action={action}
              onSubmit={
                action
                  ? undefined
                  : (e) => {
                      e.preventDefault();
                      onConfirm?.();
                    }
              }
            >
              <p className="rc-confirm-title" id={`${id}-title`}>
                {title}
              </p>
              <p className="rc-confirm-detail" id={`${id}-detail`}>
                {detail}
              </p>
              {children}
              <div className="rc-confirm-acts">
                <SubmitButton tone="danger" pending={pending} onClick={action ? () => onConfirm?.() : undefined}>
                  {confirmLabel}
                </SubmitButton>
                <button ref={cancel} type="button" className="rc-btn-quiet" onClick={() => change(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
