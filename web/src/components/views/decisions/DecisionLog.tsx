"use client";

import Link from "next/link";
import type { DecisionLogRow } from "@/server/view-types";
import { shortDate } from "./format";

/** People-only room: decisions across the viewer's rooms as a ledger, newest change first. One status word per row. */
export function DecisionLog({ rows }: { rows: DecisionLogRow[] }) {
  if (rows.length === 0) return <p className="dv-empty">No decisions yet.</p>;
  return (
    <div className="dv-list dv-ledger">
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Question</th>
            <th scope="col">Outcome</th>
            <th scope="col">Room</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.room.id}:${r.decisionId}`} className="dv-logrow" data-item-ref={r.ref}>
              <td className="dv-c-date">{shortDate(r.decidedAt ?? r.changedAt)}</td>
              <td className="dv-c-q">
                <Link href={`${r.href}?view=decisions&d=${encodeURIComponent(r.ref)}`}>{r.title}</Link>
                {r.revisit ? <span className="dv-rowline">{r.revisit}</span> : null}
              </td>
              <td className="dv-c-out">{r.chosen ? `${r.chosen}${r.decidedBy ? ` · ${r.decidedBy}` : ""}` : "Not decided"}</td>
              <td className="dv-c-room">
                <span className="dv-sr">Room: </span>
                {r.room.name}
              </td>
              <td className="dv-c-state" data-waiting={r.waitingOnYou || undefined}>
                {r.waitingOnYou ? "Waiting on you" : r.statusLabel}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
