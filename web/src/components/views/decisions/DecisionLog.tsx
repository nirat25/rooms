"use client";

import Link from "next/link";
import { DecisionGlyph, StatusMark } from "@/ui";
import type { DecisionLogRow } from "@/server/view-types";
import { shortDate } from "./format";

/** People-only room: decisions across the viewer's rooms, newest change first. */
export function DecisionLog({ rows, waitingRefs, currentRoom }: { rows: DecisionLogRow[]; waitingRefs: Set<string>; currentRoom: string }) {
  return (
    <div className="dv-list">
      <h3 className="dv-loghead">
        Decision log <span>All rooms, newest first</span>
      </h3>
      {rows.length === 0 ? <p className="dv-empty">No decisions yet.</p> : null}
      <ul>
        {rows.map((r, i) => {
          const repeat = i > 0 && rows[i - 1].room.id === r.room.id;
          const waiting = r.room.slug === currentRoom && waitingRefs.has(r.ref);
          const exception = r.status === "decided" ? "Settled" : r.status === "rethink proposed" || r.status === "reopened" ? r.statusLabel : null;
          const when = r.decidedAt ? `Decided${r.decidedBy ? ` by ${r.decidedBy}` : ""} · ${shortDate(r.decidedAt)}` : `Changed ${shortDate(r.changedAt)}`;
          return (
            <li key={`${r.room.id}:${r.decisionId}`} className="dv-row dv-logrow" data-item-ref={r.ref}>
              <Link href={`${r.href}?view=decisions&d=${encodeURIComponent(r.ref)}`} className="dv-rowbtn">
                <span className="dv-rowmain">
                  <span className="dv-rowtitle">
                    <span className="dv-tag" data-dim={repeat || undefined}>
                      <span className="dv-sr">Room: </span>
                      {r.room.name}
                    </span>
                    <DecisionGlyph />
                    <span>{r.title}</span>
                  </span>
                  <span className="dv-rowline">{when}</span>
                  {r.revisit ? <span className="dv-rowline">{r.revisit}</span> : null}
                </span>
                {waiting ? (
                  <StatusMark className="dv-rowstate" />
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
