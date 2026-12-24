"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { SubmitButton } from "@/ui";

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
