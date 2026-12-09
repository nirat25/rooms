"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./motion-context";

export type ToastProps = {
  open: boolean;
  /** What happened, in plain words. */
  message: string;
  /** When set, an action link shows (for example "Undo"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Called when the toast hides itself after `duration`, or after the action. */
  onDismiss: () => void;
  /** How long it stays, in ms (default 4200). */
  duration?: number;
  className?: string;
};

const EXIT_MS = 220;

/**
 * A glass toast with an optional action such as Undo. It sits centred above the bottom switcher
 * and hides itself. It enters with a small spring (squash and settle); under reduced motion it
 * only fades. Announced politely to screen readers.
 */
export function Toast({ open, message, actionLabel, onAction, onDismiss, duration = 4200, className = "" }: ToastProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  // Follow `open`: mount on open; fade out, then unmount, on close.
  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => {
        setShown(true);
        setLeaving(false);
      }, 0);
      return () => window.clearTimeout(t);
    }
    const t0 = window.setTimeout(() => setLeaving(true), 0);
    const t1 = window.setTimeout(() => setShown(false), EXIT_MS);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [open]);

  // Hide itself after `duration`. The message restarts the clock.
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => dismiss.current(), duration);
    return () => window.clearTimeout(t);
  }, [open, duration, message]);

  // Spring in with the Web Animations API (interruptible by the next toast replacing this one).
  useEffect(() => {
    const node = el.current;
    if (!shown || !open || !node) return;
    const a = reduced
      ? node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out", fill: "both" })
      : node.animate(
          [
            { opacity: 0, transform: "translateX(-50%) scale(0.72, 1.04)" },
            { opacity: 1, transform: "translateX(-50%) scale(1.03, 0.97)", offset: 0.6 },
            { opacity: 1, transform: "translateX(-50%) scale(1, 1)" },
          ],
          { duration: 360, easing: "cubic-bezier(0.34, 1.45, 0.64, 1)", fill: "both" },
        );
    return () => a.cancel();
  }, [shown, open, reduced, message]);

  if (!shown) return null;
  return (
    <div
      ref={el}
      role="status"
      aria-live="polite"
      className={`rm-toast ${leaving ? "rm-toast-leave" : ""} ${className}`}
    >
      <span>{message}</span>
      {actionLabel ? (
        <button
          type="button"
          className="rm-toast-action"
          onClick={() => {
            onAction?.();
            onDismiss();
          }}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
