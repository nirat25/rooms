"use client";

import type { Actor, DecisionCard } from "@/server/view-types";
import { shortDate } from "./format";

export interface DecisionGroups {
  waiting: DecisionCard[];
  open: DecisionCard[];
  decided: DecisionCard[];
  all: DecisionCard[];
}

/** The order of the index. The detail view's "1 of N" and previous/next follow it. */
export function orderDecisions(data: { open: DecisionCard[]; reopen: DecisionCard[]; decided: DecisionCard[] }): DecisionGroups {
  const waiting = [...data.open, ...data.reopen].filter((d) => d.waitingOnYou);
  const open = data.open.filter((d) => !d.waitingOnYou);
  const decided = [...data.reopen.filter((d) => !d.waitingOnYou), ...data.decided];
  return { waiting, open, decided, all: [...waiting, ...open, ...decided] };
}

/** "Sam Owner via Claude Code": a sentence form of an author. Tags use AuthorTag instead. */
export const via = (a: Actor): string => (a.ai ? `${a.name} via ${a.ai.vendor}` : a.name);

/** One line under a question in the index. */
function metaLine(d: DecisionCard): string {
  const chosen = d.options.find((o) => o.chosen);
  if (d.status === "decided" && chosen) return `${chosen.title}${d.decidedAt ? ` · ${shortDate(d.decidedAt)}` : ""}`;
  return `Raised by ${d.proposedBy.name} · ${shortDate(d.createdAt)}`;
}

function Row({ d, selected, onOpen }: { d: DecisionCard; selected: boolean; onOpen: (d: DecisionCard) => void }) {
  return (
    <li className="dv-row" data-item-ref={d.ref}>
      <button type="button" className="dv-rowbtn" aria-current={selected ? "true" : undefined} onClick={() => onOpen(d)}>
        <span className="dv-rowtitle">{d.title}</span>
        <span className="dv-rowstate" data-waiting={d.waitingOnYou || undefined}>
          {d.waitingOnYou ? "Waiting on you" : d.statusLabel}
        </span>
        <span className="dv-rowline">{metaLine(d)}</span>
      </button>
    </li>
  );
}

/** The index of decisions: the question, one status word, one line. Waiting on you first. */
export function DecisionList({ groups, selected, onOpen }: { groups: DecisionGroups; selected?: string | null; onOpen: (d: DecisionCard) => void }) {
  return (
    <nav className="dv-list" aria-label="Decisions">
      <ul>
        {groups.all.map((d) => (
          <Row key={d.id} d={d} selected={d.ref === selected} onOpen={onOpen} />
        ))}
      </ul>
    </nav>
  );
}
