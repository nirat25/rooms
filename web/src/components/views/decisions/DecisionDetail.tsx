"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AuthorTag, type AuthorLike } from "@/ui";
import { respondToReopenAction, setStanceAction } from "@/server/actions";
import type { DecisionCard, DecisionsData, EvidenceView } from "@/server/view-types";
import { shortDate } from "./format";
import { via } from "./DecisionList";
import { useAct } from "./use-act";
import { RecordOutcome } from "./RecordOutcome";
import { Check } from "@/ui";
import { followFocus } from "@/ui/focus";
import { DrawnCheck } from "../tasks/DrawnCheck";

type Base = { team: string; room: string };

/** Reports an answer so the page can show a toast, with an Undo when there is a clean inverse. */
export type Answered = (message: string, undo?: () => Promise<void>) => void;

const names = (people: { name: string }[]) => new Intl.ListFormat("en").format(people.map((p) => p.name));

/** The first band of a challenged decision. The viewer answers; the server then drops "Waiting on you". */
function ReopenBanner({ d, base, canAct, onAnswered }: { d: DecisionCard; base: Base; canAct: boolean; onAnswered: Answered }) {
  const { state, pending, run } = useAct(respondToReopenAction, base);
  const [answer, setAnswer] = useState<"reopen" | "keep" | null>(null);
  const [folded, setFolded] = useState(false);
  const reopen = d.reopen;
  const reported = useRef<unknown>(null);
  useEffect(() => {
    if (!state.ok || reported.current === state) return;
    reported.current = state;
    setFolded(true);
    if (answer === "reopen") {
      // No Undo here on purpose. Reopening shows at once to everyone and clears every keep. Deciding again would
      // not restore it: it would record you as the decider and drop the challenge, a different state, not the old one.
      onAnswered("You agreed to reopen. Everyone can rethink it now.");
      return;
    }
    // Keep has a clean inverse: take back only your own answer, so you owe an answer again.
    onAnswered("You kept the decision.", async () => {
      const fd = new FormData();
      fd.set("team", base.team);
      fd.set("room", base.room);
      fd.set("item", d.id);
      fd.set("answer", "undo-keep");
      const r = await respondToReopenAction({}, fd);
      if (r.ok) setFolded(false);
      onAnswered(r.ok ? "You took back your keep." : (r.error ?? "Could not take that back."));
    });
  }, [state, answer, onAnswered, base.team, base.room, d.id]);
  if (!reopen) return null;
  const challenge = reopen.evidence[0];
  // Once you have answered, the band stays and says who is still to answer.
  if (!reopen.waitingOnYou) {
    return (
      <div className="dv-banner" role="group" aria-label="Rethink proposed">
        <span className="dv-bannermark" data-quiet="">
          Rethink proposed
        </span>
        <p className="dv-bannertext">
          {reopen.waitingOn.length ? `Waiting on ${names(reopen.waitingOn)}. ` : ""}
          {reopen.keptBy.length ? `Kept by ${names(reopen.keptBy)}.` : ""}
        </p>
      </div>
    );
  }
  if ( folded || !canAct) return null;
  const send = (a: "reopen" | "keep") => {
    setAnswer(a);
    run({ item: d.id, answer: a });
  };
  return (
    <div className="dv-banner" role="group" aria-label="Reopen request">
      <span className="dv-bannermark">
        <i className="rm-dot" aria-hidden="true" />
        <span>Waiting on you</span>
      </span>
      <p className="dv-bannertext">
        {challenge ? (
          <>
            <strong>{via(challenge.by)}</strong> asks to reopen: {challenge.quote ?? challenge.body}
          </>
        ) : (
          "Someone asked to rethink this."
        )}
      </p>
      <span className="dv-bannerbtns">
        <button type="button" className="rc-btn" disabled={pending} onClick={() => send("reopen")}>
          Agree to reopen
        </button>
        <button type="button" className="rc-btn-quiet" disabled={pending} onClick={() => send("keep")}>
          Keep the decision
        </button>
      </span>
      {state.error ? (
        <p role="alert" className="dv-error">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

const WORD = { agrees: "agreed", concern: "have a concern", disagrees: "disagree" } as const;

/** Your own row in "Where people stand": your stance and Change, or the three choices. */
function YourRow({ d, base, canAct, viewer }: { d: DecisionCard; base: Base; canAct: boolean; viewer: DecisionsData["viewer"] }) {
  const { state, pending, run } = useAct(setStanceAction, base);
  const [changing, setChanging] = useState(false);
  const change = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<"change" | "first" | null>(null);
  const chosen = useRef<string>("");
  useEffect(() => {
    if (state.ok) {
      focusNext.current = chosen.current === "clear" ? "first" : "change";
    }
  }, [state]);
  // Focus follows the action once the new data has arrived.
  useEffect(() => {
    if (focusNext.current === "change" && d.mine) {
      followFocus(change.current);
      focusNext.current = null;
    } else if (focusNext.current === "first" && !d.mine) {
      followFocus(first.current);
      focusNext.current = null;
    }
  }, [d.mine, state]);
  const set = (stance: "agrees" | "concern" | "clear") => {
    chosen.current = stance;
    setChanging(false);
    run({ item: d.id, stance });
  };
  const ai = d.stances.find((s) => s.person.personId === viewer.personId)?.person.ai;
  const who: AuthorLike = { personId: viewer.personId, name: viewer.name, initials: viewer.initials, colorIndex: viewer.colorIndex, ...(ai ? { ai } : {}) };
  return (
    <li className="dv-you" data-you="">
      <AuthorTag who={who} you />
      {d.mine && !changing ? (
        <span className="dv-youline" aria-live="polite">
          {" "}
          <span>{WORD[d.mine]}</span>
          {canAct ? (
            <>
              {" "}
              <span aria-hidden="true">·</span>{" "}
              <button type="button" className="dv-link" ref={change} onClick={() => setChanging(true)}>
                Change
              </button>
            </>
          ) : null}
        </span>
      ) : canAct ? (
        <span role="group" aria-label="Where do you stand?" className="dv-stancebtns">
          <button type="button" className="dv-chip" ref={first} aria-pressed={d.mine === "agrees"} disabled={pending} onClick={() => set("agrees")}>
            Agree
          </button>
          <button type="button" className="dv-chip" aria-pressed={d.mine === "concern"} disabled={pending} onClick={() => set("concern")}>
            I have a concern
          </button>
          <button type="button" className="dv-chip" disabled={pending} onClick={() => set("clear")}>
            Not yet
          </button>
        </span>
      ) : null}
      {state.error ? (
        <span role="alert" className="dv-error">
          {state.error}
        </span>
      ) : null}
    </li>
  );
}

function Stands({ d, base, canAct, viewer }: { d: DecisionCard; base: Base; canAct: boolean; viewer: DecisionsData["viewer"] }) {
  const others = d.stances.filter((s) => s.person.personId !== viewer.personId);
  // A decided decision takes no new stance: its block lists the stances that were recorded, if any.
  const settled = d.status === "decided";
  const showYou = (canAct && !settled) || !!d.mine;
  if (settled && !showYou && others.length === 0) return null;
  return (
    <section className="dv-stands" aria-label="Where people stand">
      <div className="dv-stands-in">
        <h4 className="dv-h">Where people stand</h4>
        <ul className="dv-stand">
          {showYou ? <YourRow key={d.id} d={d} base={base} canAct={canAct && !settled} viewer={viewer} /> : null}
          {others.map((s) => (
            <li key={s.person.personId}>
              <AuthorTag who={s.person} />{" "}
              <span className="dv-word">{s.word}</span>
            </li>
          ))}
        </ul>
        {others.length === 0 && !showYou ? <p className="dv-evnone">No one has said yet.</p> : null}
      </div>
    </section>
  );
}

function EvidenceItem({ e }: { e: EvidenceView }) {
  return (
    <li className="dv-quote">
      <p>“{e.quote ?? e.body}”</p>
      <span className="dv-evby">
        <AuthorTag who={e.by} />
        {e.source ? (
          e.source.url ? (
            <a href={e.source.url} rel="noreferrer noopener" target="_blank">
              {e.source.label}
            </a>
          ) : (
            <span>{e.source.label}</span>
          )
        ) : null}
      </span>
    </li>
  );
}

function EvidenceColumn({ title, items }: { title: string; items: EvidenceView[] }) {
  return (
    <div className="dv-evcol">
      <h5>
        {title} <span>{items.length}</span>
      </h5>
      <ul>
        {items.map((e) => (
          <EvidenceItem key={e.id} e={e} />
        ))}
      </ul>
    </div>
  );
}

function Evidence({ d }: { d: DecisionCard }) {
  const f = d.evidence.for;
  const a = d.evidence.against;
  const one = f.length === 0 || a.length === 0;
  return (
    <section className="dv-ev" aria-label="Evidence">
      <h4 className="dv-h">Evidence</h4>
      {f.length + a.length === 0 ? (
        <p className="dv-evnone">No evidence yet.</p>
      ) : (
        <>
          <div className="dv-evcols" data-one={one || undefined}>
            {f.length ? <EvidenceColumn title="For" items={f} /> : null}
            {a.length ? <EvidenceColumn title="Against" items={a} /> : null}
          </div>
          {f.length === 0 ? <p className="dv-evnone">Nothing for yet.</p> : null}
          {a.length === 0 ? <p className="dv-evnone">Nothing against yet.</p> : null}
        </>
      )}
    </section>
  );
}

/**
 * One decision as a document: the reopen request as the first band, the question, one line of facts, options,
 * evidence in two columns, and "Where people stand" fixed at the bottom of the page.
 * `nav` adds the back bar and previous/next of the narrow layout.
 */
export function DecisionDetail({
  d,
  base,
  canAct,
  viewer,
  focusTitle,
  nav,
  onAnswered,
  onRecording,
  onRecorded,
  said,
}: {
  d: DecisionCard;
  base: Base;
  canAct: boolean;
  viewer: DecisionsData["viewer"];
  focusTitle: boolean;
  nav?: { index: number; total: number; prev?: DecisionCard; next?: DecisionCard; onBack: () => void; onGo: (d: DecisionCard) => void };
  onAnswered: Answered;
  /** The outcome form opened: the page keeps this decision in front, also once it is decided. */
  onRecording: (ref: string) => void;
  onRecorded: () => void;
  /** A confirmation for the top row, on a narrow screen. */
  said?: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // Only a change of decision moves focus: a resize must not pull it out of an open form.
  const narrow = useRef(focusTitle);
  useEffect(() => {
    narrow.current = focusTitle;
  }, [focusTitle]);
  useEffect(() => {
    if (narrow.current) title.current?.focus({ preventScroll: true });
  }, [d.id]);
  const [recording, setRecording] = useState(false);
  const chosen = d.options.find((o) => o.chosen);
  const decidedLine = d.status === "decided" && !!chosen && !!d.decidedBy;
  // Seen open here and now decided: the choice is drawn once, in front of the person.
  const [openSeen, setOpenSeen] = useState<string | null>(null);
  const seen = d.status !== "decided" || openSeen === d.id ? d.id : null;
  if (seen !== openSeen) setOpenSeen(seen);
  const moment = decidedLine && openSeen === d.id;
  const why = decidedLine ? d.notes.find((n) => n.why) : undefined;
  const notes = d.notes.filter((n) => n !== why);
  return (
    <article className="dv-detail" aria-label={d.title} data-recording={recording || undefined}>
      {nav ? (
        <div className="dv-bar">
          <button type="button" className="dv-back" onClick={nav.onBack}>
            <span aria-hidden="true">‹ </span>
            All decisions
          </button>
          <div className="dv-nav">
            <span className="dv-slot">
              <span className="dv-frac">
                {nav.index + 1} of {nav.total}
              </span>
              {said}
            </span>
            <button type="button" className="dv-step" disabled={!nav.prev} aria-label={nav.prev ? `Previous decision: ${nav.prev.title}` : "Previous decision"} onClick={() => nav.prev && nav.onGo(nav.prev)}>
              ‹
            </button>
            <button type="button" className="dv-step" disabled={!nav.next} aria-label={nav.next ? `Next decision: ${nav.next.title}` : "Next decision"} onClick={() => nav.next && nav.onGo(nav.next)}>
              ›
            </button>
          </div>
        </div>
      ) : null}

      <div className="dv-page" data-doc-ref={d.ref}>
        <ReopenBanner key={d.id} d={d} base={base} canAct={canAct} onAnswered={onAnswered} />
        {/* What a catch-up link lights on a phone, where there is no list row beside it. */}
        <div data-item-ref={d.ref}>
          <h3 className="dv-title" ref={title} tabIndex={-1}>
            {d.title}
          </h3>
          {decidedLine ? <p className="dv-outcome">{chosen.title}</p> : null}
          {why ? (
            <p className="dv-why">
              <span>Why</span> {why.body}
            </p>
          ) : null}
          <p className="dv-meta">
            {decidedLine ? (
              <>
                Decided by <AuthorTag who={d.decidedBy!} avatar={false} />
                {d.decidedAt ? <> · {shortDate(d.decidedAt)}</> : null}
              </>
            ) : (
              <>
                {d.statusLabel} · Raised by <AuthorTag who={d.proposedBy} avatar={false} /> · {shortDate(d.createdAt)}
              </>
            )}
          </p>
        </div>
        {d.promises.length ? (
          <ul className="dv-promises" aria-label="Revisit promise">
            {d.promises.map((p) => (
              <li key={p.id}>
                {p.text} <span>· {p.owner} will look</span>
              </li>
            ))}
          </ul>
        ) : null}

        {/* While recording, the form's rows are the options. */}
        {recording ? null : (
          <>
            <h4 className="dv-h">Options</h4>
            <ol className="dv-opts" data-decided={decidedLine || undefined} data-moment={moment || undefined}>
              {d.options.map((o, i) => (
                <li key={o.id} data-chosen={o.chosen || undefined} data-cut={o.cut ? true : undefined}>
                  <span className="dv-on">{i + 1}</span>
                  <span className="dv-ot">
                    <span className="dv-oh">
                      <b>{o.title}</b>
                      {o.chosen ? <span className="dv-oflag">
                            {moment ? <DrawnCheck size={14} /> : <Check on size={14} />}
                            Chosen
                          </span> : o.cut ? <span className="dv-oflag dv-oflag-cut">Cut</span> : null}
                    </span>
                    {o.summary !== o.title ? <span>{o.summary}</span> : null}
                    {o.cut ? <span>Reason: {o.cut.reason}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}

        {canAct && d.status !== "decided" ? (
          <RecordOutcome
            key={`outcome-${d.id}`}
            d={d}
            base={base}
            onOpenChange={(open) => {
              setRecording(open);
              if (open) onRecording(d.ref);
            }}
            onDone={() => {
              onRecorded();
              const from = document.activeElement;
              requestAnimationFrame(() => followFocus(title.current, from));
            }}
          />
        ) : null}

        {notes.length ? (
          <section aria-label="Notes">
            <h4 className="dv-h">Notes</h4>
            <ul className="dv-notes">
              {notes.map((n) => (
                <li key={n.id}>
                  <p>{n.body}</p>
                  <AuthorTag who={n.by} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Evidence d={d} />
      </div>
      <Stands d={d} base={base} canAct={canAct} viewer={viewer} />
    </article>
  );
}
