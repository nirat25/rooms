import { DecisionGlyph, StatusMark } from "@/ui";
import { byText, type ItemView, type RoomView } from "@/lib/room-view";

// Wave 2: a simple, correct list. Wave 3 replaces this file with the full decisions view.

const STATUS_WORDS: Record<string, string> = { open: "Open question", reopened: "Rethink proposed", decided: "Settled" };

function Decision({ d }: { d: ItemView }) {
  const settled = d.status === "decided";
  return (
    <li className="rv-item" data-item-ref={d.ref}>
      <p className="rv-title">
        <DecisionGlyph />
        <span>{d.title}</span>
      </p>
      <p className="rv-meta">
        {settled ? <StatusMark kind="quiet">{STATUS_WORDS.decided}</StatusMark> : <span>{STATUS_WORDS[d.status ?? "open"] ?? d.status}</span>}
        <span aria-hidden="true"> · </span>
        <span>{byText(d.by)}</span>
      </p>
      {d.options?.length ? (
        <ul className="rv-sub">
          {d.options.map((o, i) => (
            <li key={i}>
              <strong>{o.title}</strong>
              {o.chosen ? " (chosen)" : ""}
              {o.cutReason ? " (cut)" : ""}: {o.summary}
            </li>
          ))}
        </ul>
      ) : null}
      {d.agreement?.length ? (
        <p className="rv-meta">{d.agreement.map((a) => `${a.person}: ${a.stance}`).join(" · ")}</p>
      ) : null}
    </li>
  );
}

export function DecisionsView({ view }: { view: RoomView }) {
  if (view.openDecisions.length === 0 && view.decidedDecisions.length === 0) return <p className="rv-empty">No decisions yet.</p>;
  return (
    <div className="rv">
      <h3 className="rv-group">Open</h3>
      {view.openDecisions.length ? (
        <ul>
          {view.openDecisions.map((d) => (
            <Decision key={d.id} d={d} />
          ))}
        </ul>
      ) : (
        <p className="rv-empty">Nothing open.</p>
      )}
      {view.decidedDecisions.length ? (
        <>
          <h3 className="rv-group">Settled</h3>
          <ul>
            {view.decidedDecisions.map((d) => (
              <Decision key={d.id} d={d} />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
