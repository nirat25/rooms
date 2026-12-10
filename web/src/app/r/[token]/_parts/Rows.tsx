import type { ItemView } from "@/lib/room-view";
import { By, When } from "./who";

const KIND: Record<string, string> = { message: "Message", check: "Check", task: "Task" };

function kindLabel(v: ItemView): string {
  const m = /^evidence \((.+)\)$/.exec(v.label);
  if (m) return m[1][0].toUpperCase() + m[1].slice(1);
  return KIND[v.kind] ?? "Evidence";
}

/** A task as one compact row. */
export function TaskRow({ t }: { t: ItemView }) {
  return (
    <li className="trow" data-item-ref={t.ref}>
      <span className={`pill st-${t.status}`}>{t.status === "open" ? "Open" : t.status === "claimed" ? "Claimed" : "Done"}</span>
      <div className="tx">
        <span className="strong">{t.title}</span>
        {t.body ? <small>{t.body}</small> : null}
      </div>
      <span className="who">{t.claimedBy ? <By by={t.claimedBy} /> : <By by={t.by} />}</span>
    </li>
  );
}

/** A message, piece of evidence or check in the timeline. */
export function TimelineRow({ v }: { v: ItemView }) {
  return (
    <li className="mrow" data-item-ref={v.ref}>
      <p className="meta">
        <By by={v.by} />
        <span className="kd">{kindLabel(v)}</span>
        {v.stance ? <span className={`vt ${v.stance === "for" ? "yes" : "no"}`}>{v.stance === "for" ? "For" : "Against"}</span> : null}
        <When at={v.at} />
      </p>
      {v.addressedTo ? <p className="to">To {v.addressedTo}</p> : null}
      {v.body ? <p className="body">{v.body}</p> : null}
      {v.quote ? <blockquote>{v.quote}</blockquote> : null}
      {v.result ? <p className="to">Result: {v.result}</p> : null}
    </li>
  );
}
