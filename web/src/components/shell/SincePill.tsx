"use client";

import "./since-pill.css";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { markSinceSeenAction, startSinceAction } from "@/server/since-actions";
import { GlassPopover, SubmitButton } from "@/ui";
import { FocusTrap } from "./focus-trap";
import { useArrival } from "./use-arrival";
import { followFocus } from "@/ui/focus";

export interface SinceData {
  /** Newest event seq the list was built from. */
  seq: number;
  firstVisit: boolean;
  total: number;
  lines: string[];
}

const MAX_LINES = 5;
/** "D-1" and "T-1" are for the AIs' brief. A person reads the title; the ref makes the line a link. */
const ITEM_REF = / ([DT]-\d+) (?=")/;
/** The brief's closing count line, for example "And 3 other changes." */
const COUNT_LINE = /^(And )?(at least )?\d+ (other )?changes?\.$/;
/** Time for the pill to shrink away before the server drops it. */
const LEAVE_MS = 160;

export function SincePill({ team, room, since }: { team: string; room: string; since: SinceData }) {
  const { firstVisit, seq, total, lines } = since;
  const started = useRef("");
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [goneSeq, setGoneSeq] = useState<number | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const arrive = useArrival();
  const path = usePathname();

  useEffect(() => {
    const key = `${team}/${room}`;
    if (!firstVisit || started.current === key) return;
    started.current = key;
    const form = new FormData();
    form.set("team", team);
    form.set("room", room);
    form.set("seq", String(seq));
    void startSinceAction(form);
  }, [firstVisit, team, room, seq]);

  if (firstVisit || total === 0) return null;
  const named = lines.filter((l) => !COUNT_LINE.test(l));
  // Only unnamed changes: the count line is all there is to say.
  const shown = named.length ? named.slice(0, MAX_LINES) : lines;
  const more = named.length ? total - shown.length : 0;
  const atLeast = lines.some((l) => COUNT_LINE.test(l) && l.includes("at least")) ? "at least " : "";
  const count = `${atLeast}${total} new`;

  // Outside the form's transition, so the pill starts to leave at once.
  const leave = () => {
    setGoneSeq(seq);
    window.setTimeout(() => {
      close();
      // The pill is about to go, so the keyboard moves on to the view that is open.
      followFocus(document.querySelector<HTMLElement>('.rs-bottom [role="radio"][aria-checked="true"]'), null, { preventScroll: true });
    }, 0);
  };
  const seen = async (form: FormData) => {
    await new Promise((r) => setTimeout(r, LEAVE_MS));
    await markSinceSeenAction(form);
  };

  return (
    <div ref={anchor} className="since-at" data-leaving={goneSeq === seq || undefined}>
      <button
        type="button"
        className="since-pill"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${count} since you were last here`}
        onClick={() => setOpen((o) => !o)}
      >
        <i className="since-dot" aria-hidden="true" />
        <span>
          {count}
          <span className="since-long"> since you were last here</span>
        </span>
      </button>
      <GlassPopover open={open} onClose={close} anchorRef={anchor} placement="bottom" label="Since you were last here" width={380}>
        <FocusTrap>
          <div className="since-sheet">
            <h2>Since you were last here</h2>
            <ul>
              {shown.map((line, i) => {
                const ref = ITEM_REF.exec(line)?.[1];
                const text = line.replace(ITEM_REF, " ");
                const view = ref?.startsWith("D") ? "decisions" : "tasks";
                return (
                  <li key={i}>
                    {ref ? (
                      <Link
                        href={`${path}?view=${view}${view === "decisions" ? `&d=${ref}` : ""}`}
                        scroll={false}
                        onClick={() => {
                          setOpen(false);
                          arrive(ref, view);
                        }}
                      >
                        {text}
                      </Link>
                    ) : (
                      <span>{text}</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {more > 0 ? (
              <p>
                and {atLeast}
                {more} more changes
              </p>
            ) : null}
            <form action={seen} onSubmit={leave}>
              <input type="hidden" name="team" value={team} />
              <input type="hidden" name="room" value={room} />
              <input type="hidden" name="seq" value={seq} />
              <SubmitButton tone="main">Mark as seen</SubmitButton>
            </form>
          </div>
        </FocusTrap>
      </GlassPopover>
    </div>
  );
}
