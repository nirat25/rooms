"use client";

import { useCallback, useEffect, useState } from "react";
import { adminLogAction, type AdminLogState } from "@/server/audit-actions";
import { auditSentence, auditTime } from "@/lib/audit-line";

/** Team owners only: who did which admin action, newest first. */
export function AdminLog({ team }: { team: string }) {
  const [log, setLog] = useState<AdminLogState | "error" | null>(null);
  const load = useCallback(() => {
    adminLogAction(team).then(setLog, () => setLog("error"));
  }, [team]);
  useEffect(load, [load]);
  return (
    <section className="st-sec" aria-label="Admin log">
      <h2>Admin log</h2>
      {log === null ? (
        <div className="st-loading" role="status">
          <span className="sr-only">Loading the admin log</span>
          <span />
          <span />
          <span />
        </div>
      ) : log === "error" ? (
        <div className="st-acts">
          <p className="rc-error" role="alert">
            The admin log could not be loaded.
          </p>
          <button
            type="button"
            className="rc-btn-quiet"
            onClick={() => {
              setLog(null);
              load();
            }}
          >
            Try again
          </button>
        </div>
      ) : log.gated ? (
        <p className="st-note">The admin log is part of the Team plan.</p>
      ) : log.lines.length === 0 ? (
        <p className="st-note">Nothing yet. Invites, tokens and other admin actions show here.</p>
      ) : (
        <ul className="st-log" aria-label="Admin log lines">
          {log.lines.map((l) => (
            <li key={l.id}>
              <time dateTime={l.at}>{auditTime(l.at)}</time>
              <span className="sr-only"> · </span>
              <span>
                <b>{l.actorName}</b>
                {auditSentence(l).slice(l.actorName.length)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
