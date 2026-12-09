"use client";

import { useEffect, useRef, useState } from "react";
import { Disc, GlassButton } from "@/ui";
import { respondToReopenAction, setStanceAction } from "@/server/actions";
import type { DecisionCard, EvidenceView } from "@/server/view-types";
import { shortDate } from "./format";
import { useAct } from "./use-act";

type Base = { team: string; room: string };

/** Slim banner on top of a challenged decision. The viewer answers; the server then drops "Waiting on you". */
export type Answered = (message: string, undo?: () => Promise<void>) => void;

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
  if (!reopen.waitingOnYou || folded || !canAct) return null;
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
        <strong>Reopen this decision?</strong> {challenge ? challenge.quote ?? challenge.body : "Someone asked to rethink this."}
      </p>
      <span className="dv-bannerbtns">
        <GlassButton variant="primary" size="sm" disabled={pending} onClick={() => send("reopen")}>
          Agree to reopen
        </GlassButton>
        <GlassButton variant="secondary" size="sm" disabled={pending} onClick={() => send("keep")}>
          Keep the decision
        </GlassButton>
      </span>
      {state.error ? (
        <p role="alert" className="dv-error">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

function Stand({ d, base, canAct }: { d: DecisionCard; base: Base; canAct: boolean }) {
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
      change.current?.focus();
      focusNext.current = null;
    } else if (focusNext.current === "first" && !d.mine) {
      first.current?.focus();
      focusNext.current = null;
    }
  }, [d.mine, state]);
  const set = (stance: "agrees" | "concern" | "clear") => {
    chosen.current = stance;
    setChanging(false);
    run({ item: d.id, stance });
  };
  const youWord = d.mine ? (d.mine === "agrees" ? "You agreed" : d.mine === "concern" ? "You have a concern" : "You disagree") : "";
  return (
    <div className="dv-yours">
      {d.mine && !changing ? (
        <p className="dv-youline" aria-live="polite">
          <span>{youWord}</span> <span aria-hidden="true">·</span>{" "}
          {canAct ? (
            <button type="button" className="dv-link" ref={change} onClick={() => setChanging(true)}>
              Change
            </button>
          ) : null}
        </p>
      ) : canAct ? (
        <div role="group" aria-label="Where do you stand?" className="dv-stancebtns">
          <span className="dv-ask" aria-hidden="true">
            Where do you stand?
          </span>
          <button type="button" className="dv-chip" ref={first} aria-pressed={d.mine === "agrees"} disabled={pending} onClick={() => set("agrees")}>
            Agree
          </button>
          <button type="button" className="dv-chip" aria-pressed={d.mine === "concern"} disabled={pending} onClick={() => set("concern")}>
            I have a concern
          </button>
          <button type="button" className="dv-chip" disabled={pending} onClick={() => set("clear")}>
            Not yet
          </button>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="dv-error">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

function EvidenceItem({ e, kind }: { e: EvidenceView; kind: "for" | "against" }) {
  return (
    <li className="dv-quote" data-kind={kind}>
      <p>“{e.quote ?? e.body}”</p>
      <span>
        {e.source ? (
          e.source.url ? (
            <a href={e.source.url} rel="noreferrer noopener" target="_blank">
              {e.source.label}
            </a>
          ) : (
            e.source.label
          )
        ) : null}
        {e.source ? " · " : ""}
        {e.by.text}
      </span>
    </li>
  );
}

function Evidence({ d }: { d: DecisionCard }) {
  const f = d.evidence.for;
  const a = d.evidence.against;
  if (f.length + a.length === 0) return <p className="dv-evnone">Evidence: none yet</p>;
  return (
    <details className="dv-ev">
      <summary>
        <span>
          Evidence: <span className="dv-for">{f.length} for</span>, <span className="dv-against">{a.length} against</span>
        </span>
        <span className="dv-chev" aria-hidden="true">
          ▾
        </span>
      </summary>
      {f.length ? (
        <>
          <h4 className="dv-evh dv-for">For <span>{f.length}</span></h4>
          <ul>
            {f.map((e) => (
              <EvidenceItem key={e.id} e={e} kind="for" />
            ))}
          </ul>
        </>
      ) : null}
      {a.length ? (
        <>
          <h4 className="dv-evh dv-against">Against <span>{a.length}</span></h4>
          <ul>
            {a.map((e) => (
              <EvidenceItem key={e.id} e={e} kind="against" />
            ))}
          </ul>
        </>
      ) : null}
    </details>
  );
}

export function DecisionDetail({
  d,
  index,
  total,
  prev,
  next,
  base,
  canAct,
  onBack,
  onGo,
  onAnswered,
}: {
  d: DecisionCard;
  index: number;
  total: number;
  prev?: DecisionCard;
  next?: DecisionCard;
  base: Base;
  canAct: boolean;
  onBack: () => void;
  onGo: (d: DecisionCard) => void;
  onAnswered: Answered;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [d.id]);
  const chosen = d.options.find((o) => o.chosen);
  // A decided decision says who decided and when; "Raised by" would repeat it, so it shows for open decisions only.
  const decidedLine = d.status === "decided" && !!chosen && !!d.decidedBy;
  const waitingNames = d.reopen?.waitingOn.map((p) => p.name) ?? [];
  const keptNames = d.reopen?.keptBy.map((p) => p.name) ?? [];
  return (
    <article className="dv-detail" aria-label={d.title}>
      <div className="dv-bar">
        <GlassButton variant="quiet" size="sm" icon="back" onClick={onBack}>
          All decisions
        </GlassButton>
        <div className="dv-nav">
          <span className="dv-frac">
            {index + 1} of {total}
          </span>
          <button type="button" className="dv-step" disabled={!prev} aria-label={prev ? `Previous decision: ${prev.title}` : "Previous decision"} onClick={() => prev && onGo(prev)}>
            ‹
          </button>
          <button type="button" className="dv-step" disabled={!next} aria-label={next ? `Next decision: ${next.title}` : "Next decision"} onClick={() => next && onGo(next)}>
            ›
          </button>
        </div>
      </div>

      <ReopenBanner key={d.id} d={d} base={base} canAct={canAct} onAnswered={onAnswered} />

      <div className="dv-body" data-item-ref={d.ref}>
        <h3 className="dv-title" ref={title} tabIndex={-1}>
          {d.title}
        </h3>
        <p className="dv-sum">
          {decidedLine ? (
            <>
              {chosen.title}
              {d.decidedBy ? <> · Decided by {d.decidedBy.text}</> : null}
              {d.decidedAt ? <> · {shortDate(d.decidedAt)}</> : null}
            </>
          ) : (
            d.statusLabel
          )}
        </p>
        {decidedLine ? null : (
          <p className="dv-raised">
            Raised by {d.proposedBy.text} · {shortDate(d.createdAt)}
          </p>
        )}
        {d.reopen && !d.reopen.waitingOnYou ? (
          <p className="dv-raised">
            Rethink proposed
            {waitingNames.length ? ` · waiting on ${waitingNames.join(", ")}` : ""}
            {keptNames.length ? ` · kept by ${keptNames.join(", ")}` : ""}
          </p>
        ) : null}
        {d.promises.length ? (
          <ul className="dv-promises" aria-label="Revisit promise">
            {d.promises.map((p) => (
              <li key={p.id}>
                {p.text} <span>· {p.owner} will look</span>
              </li>
            ))}
          </ul>
        ) : null}

        <h4 className="dv-h">Options</h4>
        <ol className="dv-opts">
          {d.options.map((o, i) => (
            <li key={o.id} data-chosen={o.chosen || undefined} data-cut={o.cut ? true : undefined}>
              <span className="dv-on">{i + 1}</span>
              <span className="dv-ot">
                <span className="dv-oh">
                  <b>{o.title}</b>
                  {o.chosen ? <span className="dv-oflag">Chosen</span> : o.cut ? <span className="dv-oflag dv-oflag-cut">Cut</span> : null}
                </span>
                <span>{o.summary}</span>
                {o.cut ? <span>Reason: {o.cut.reason}</span> : null}
              </span>
            </li>
          ))}
        </ol>

        <h4 className="dv-h">Where people stand</h4>
        {d.stances.length ? (
          <ul className="dv-stand">
            {d.stances.map((s) => (
              <li key={s.person.personId}>
                <Disc name={s.person.name} initials={s.person.initials} tone={s.person.colorIndex} size="sm" />
                <span>
                  <b>{s.person.name}</b> {s.word}
                  {s.person.ai ? <span className="dv-via"> via {s.person.ai.vendor}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dv-evnone">No one has said yet.</p>
        )}
        <Stand key={d.id} d={d} base={base} canAct={canAct} />

        <Evidence d={d} />
      </div>
    </article>
  );
}
