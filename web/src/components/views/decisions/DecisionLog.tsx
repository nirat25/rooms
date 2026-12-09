"use client";

import Link from "next/link";
import { StatusMark } from "@/ui";
import type { DecisionLogRow } from "@/server/view-types";
import { shortDate } from "./format";

/** People-only room: decisions across the viewer's rooms, newest change first. */
export function DecisionLog({ rows }: { rows: DecisionLogRow[] }) {
  return (
    <div className="dv-list">
      {rows.length === 0 ? <p className="dv-empty">No decisions yet.</p> : null}
      <ul>
        {rows.map((r) => {
          const waiting = r.waitingOnYou;
          const exception = r.status === "decided" ? "Settled" : r.status === "rethink proposed" || r.status === "reopened" ? r.statusLabel : null;
          const when = r.decidedAt ? `Decided by ${r.decidedBy ?? "the room"} · ${shortDate(r.decidedAt)}` : `Changed ${shortDate(r.changedAt)}`;
          return (
            <li key={`${r.room.id}:${r.decisionId}`} className="dv-row dv-logrow" data-item-ref={r.ref}>
              <Link href={`${r.href}?view=decisions&d=${encodeURIComponent(r.ref)}`} className="dv-rowbtn">
                <span className="dv-rowmain">
                  <span className="dv-rowtitle">
                    <span>{r.title}</span>
                  </span>
                  <span className="dv-rowline">
                    <span className="dv-sr">Room: </span>
                    {r.room.name} · {when}
                  </span>
                  {r.revisit ? <span className="dv-rowline">{r.revisit}</span> : null}
                </span>
                {waiting ? (
                  <StatusMark kind="words" className="dv-rowstate" />
                ) : exception ? (
                  <StatusMark kind="quiet" className="dv-rowstate">
                    {exception}
                  </StatusMark>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
