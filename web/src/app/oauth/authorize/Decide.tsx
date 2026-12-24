"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { SubmitButton } from "@/ui";

/** Long enough for a slow answer, short enough that nobody is stuck. */
const AGAIN_MS = 6000;

/** Allow and Cancel. The form posts natively; these only show which answer is on its way. */
export function Decide() {
  const [sent, setSent] = useState<"allow" | "deny" | null>(null);
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) setSent(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  // An app address (cursor://…) opens a browser prompt and leaves this page up. If the person dismisses it,
  // the buttons must work again.
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), AGAIN_MS);
    return () => clearTimeout(t);
  }, [sent]);
  // Marked after the browser has taken the button's name and value; a second click sends nothing.
  const answer = (value: "allow" | "deny") => (e: MouseEvent) => {
    if (sent) e.preventDefault();
    else if (value === "deny" || (e.currentTarget as HTMLButtonElement).form?.checkValidity()) setTimeout(() => setSent(value));
  };
  return (
    <div className="oc-actions">
      <SubmitButton name="decision" value="allow" pending={sent === "allow"} onClick={answer("allow")}>
        Allow
      </SubmitButton>
      <SubmitButton name="decision" value="deny" tone="quiet" pending={sent === "deny"} onClick={answer("deny")} formNoValidate>
        Cancel
      </SubmitButton>
    </div>
  );
}
