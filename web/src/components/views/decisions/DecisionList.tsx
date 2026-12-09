"use client";

import { DecisionGlyph, StatusMark } from "@/ui";
import type { DecisionCard } from "@/server/view-types";
import { shortDate } from "./format";

export interface DecisionGroups {
  waiting: DecisionCard[];
  open: DecisionCard[];
  decided: DecisionCard[];
  all: DecisionCard[];
}

/** The order of the list. The detail view's "1 of N" and previous/next follow it. */
export function orderDecisions(data: { open: DecisionCard[]; reopen: DecisionCard[]; decided: DecisionCard[] }): DecisionGroups {
  const waiting = [...data.open, ...data.reopen].filter((d) => d.waitingOnYou);
  const open = data.open.filter((d) => !d.waitingOnYou);
  const decided = [...data.reopen.filter((d) => !d.waitingOnYou), ...data.decided];
  return { waiting, open, decided, all: [...waiting, ...open, ...decided] };
}

function Row({ d, onOpen, inWaiting }: { d: DecisionCard; onOpen: (d: DecisionCard) => void; inWaiting: boolean }) {
  const promise = d.promises.find((p) => !p.done) ?? d.promises[0];
  const exception = d.waitingOnYou ? null : d.group === "reopen" || d.status === "reopened" ? d.statusLabel : null;
  return (
    <li className="dv-row" data-item-ref={d.ref}>
      <button type="button" className="dv-rowbtn" onClick={() => onOpen(d)}>
        <span className="dv-rowmain">
          <span className="dv-rowtitle">
            <DecisionGlyph />
            <span>{d.title}</span>
          </span>
          {promise ? <span className="dv-rowline">{promise.text}</span> : null}
          <span className="dv-rowline">
            Raised by {d.proposedBy.text} · {shortDate(d.createdAt)}
          </span>
        </span>
        {d.waitingOnYou ? (
          inWaiting ? null : <StatusMark className="dv-rowstate" />
        ) : exception ? (
          <StatusMark kind="quiet" className="dv-rowstate">
            {exception}
          </StatusMark>
        ) : null}
      </button>
    </li>
  );
}

function Group({ title, items, onOpen, waiting = false }: { title: string; items: DecisionCard[]; onOpen: (d: DecisionCard) => void; waiting?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section className="dv-group" aria-label={title}>
      <h3 className="dv-grouphead" data-waiting={waiting || undefined}>
        {waiting ? <i className="rm-dot" aria-hidden="true" /> : null}
        {title}
      </h3>
      <ul>
        {items.map((d) => (
          <Row key={d.id} d={d} onOpen={onOpen} inWaiting={waiting} />
        ))}
      </ul>
    </section>
  );
}

export function DecisionList({ groups, onOpen }: { groups: DecisionGroups; onOpen: (d: DecisionCard) => void }) {
  return (
    <div className="dv-list">
      <Group title="Waiting on you" items={groups.waiting} onOpen={onOpen} waiting />
      <Group title="Open questions" items={groups.open} onOpen={onOpen} />
      <Group title="Decided" items={groups.decided} onOpen={onOpen} />
    </div>
  );
}
