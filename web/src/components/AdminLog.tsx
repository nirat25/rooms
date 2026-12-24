"use client";

import { useState } from "react";
import { auditText } from "@/lib/audit-line";
import { adminLogAction, type AdminLogState } from "@/server/audit-actions";

/** For owners, in the team menu: who did which admin action, and when. Loaded each time it is opened. */
export function AdminLog({ team }: { team: string }) {
  const [state, setState] = useState<AdminLogState | "failed" | null>(null);
  const load = () => adminLogAction(team).then(setState, () => setState("failed"));
  return (
    <details className="w-full" onToggle={(e) => e.currentTarget.open && void load()}>
      <summary className="rs-label cursor-pointer">Admin log</summary>
      {state === null ? (
        <p className="rs-quiet">Loading…</p>
      ) : state === "failed" ? (
        <p role="alert" className="rs-quiet">
          The admin log could not be loaded. Close it and open it again.
        </p>
      ) : state.gated ? (
        <p className="rs-quiet">The admin log is part of the Team plan.</p>
      ) : state.lines.length === 0 ? (
        <p className="rs-quiet">Nothing yet.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm break-words" aria-label="Admin log lines">
          {state.lines.map((l) => (
            <li key={l.id}>{auditText(l)}</li>
          ))}
        </ul>
      )}
    </details>
  );
}
